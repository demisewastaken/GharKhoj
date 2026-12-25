import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { access, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { QueryResult, QueryResultRow } from 'pg';
import sharp from 'sharp';

import { buildApp, isAllowedOrigin, parseCorsOrigin } from '../src/app.js';
import { buildPgPoolConfig } from '../src/db/pool.js';
import { type AppEnv, loadEnv } from '../src/env.js';
import { ListListingsQuerySchema } from '../src/schemas/listing.js';
import type { QueryableDb } from '../src/services/otp.js';
import { haversineDistanceMeters, maxStraightLineMetersForWalk } from '../src/utils/campuses.js';
import { hammingDistance } from '../src/utils/phash.js';
import { SlidingWindowRateLimiter } from '../src/utils/rate-limit.js';

interface MemUser {
  id: string;
  phone_e164: string;
  full_name: string | null;
  created_at: Date;
}

interface MemOtp {
  id: string;
  phone_e164: string;
  code_hash: string;
  expires_at: Date;
  attempts: number;
  created_at: Date;
}

interface MemListing {
  id: string;
  owner_id: string;
  category: 'room_flat' | 'hostel' | 'house' | 'land';
  listing_purpose: 'rent' | 'sale';
  area_label: string | null;
  road_access: string | null;
  title: string;
  municipality: 'Kathmandu' | 'Lalitpur' | 'Pokhara' | 'Bhaktapur' | 'Chitwan';
  tole_landmark: string;
  description: string;
  rent_paisa: string;
  latitude: number;
  longitude: number;
  capture_source: 'camera';
  photo_path: string | null;
  photo_urls: string[];
  phash: string | null;
  phash_popcount: number | null;
  image_phashes: string[];
  details: unknown;
  water_supply: '24_7' | 'scheduled' | 'tanker';
  has_inverter: boolean;
  has_bike_parking: boolean;
  curfew_time: string | null;
  is_rented: boolean;
  created_at: Date;
  updated_at: Date;
}

function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? null;
  }
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

class InMemoryDb implements QueryableDb {
  users: MemUser[] = [];
  otps: MemOtp[] = [];
  listings: MemListing[] = [];
  savedListings: Array<{ user_id: string; listing_id: string; created_at: Date }> = [];
  callLogs: Array<{ id: string; listing_id: string; caller_id: string; created_at: Date }> = [];
  mediaBlobs = new Map<string, { content_type: string; data: Buffer }>();

  private medianFor(municipality: string, category: string): number | null {
    if (category !== 'room_flat' && category !== 'hostel') {
      return null;
    }
    const rents = this.listings
      .filter(
        (l) =>
          l.municipality === municipality &&
          l.category === category &&
          l.listing_purpose === 'rent',
      )
      .map((l) => Number.parseInt(l.rent_paisa, 10));
    return medianOf(rents);
  }

  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values: unknown[] = [],
  ): Promise<QueryResult<R>> {
    const sql = text.replace(/\s+/g, ' ').trim();

    if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
      return { rows: [], rowCount: 0, command: sql, oid: 0, fields: [] };
    }

    if (
      sql.startsWith('ALTER TABLE listings') ||
      sql.startsWith('ALTER TABLE users') ||
      sql.startsWith('CREATE TABLE IF NOT EXISTS media_blobs') ||
      sql.startsWith('CREATE TABLE IF NOT EXISTS saved_listings') ||
      sql.startsWith('CREATE INDEX IF NOT EXISTS idx_saved_listings_user_created')
    ) {
      return { rows: [], rowCount: 0, command: 'DDL', oid: 0, fields: [] };
    }

    if (sql.startsWith('INSERT INTO media_blobs')) {
      const [key, contentType, data] = values as [string, string, Buffer];
      if (!this.mediaBlobs.has(key)) {
        this.mediaBlobs.set(key, { content_type: contentType, data: Buffer.from(data) });
      }
      return { rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    if (sql.startsWith('SELECT content_type, data FROM media_blobs')) {
      const [key] = values as [string];
      const blob = this.mediaBlobs.get(key);
      return {
        rows: (blob ? [blob] : []) as unknown as R[],
        rowCount: blob ? 1 : 0,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('DELETE FROM media_blobs')) {
      const [key] = values as [string];
      this.mediaBlobs.delete(key);
      return { rows: [], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql === 'DELETE FROM otp_codes WHERE expires_at <= NOW()') {
      const now = Date.now();
      const before = this.otps.length;
      this.otps = this.otps.filter((o) => o.expires_at.getTime() > now);
      return { rows: [], rowCount: before - this.otps.length, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql.startsWith('DELETE FROM otp_codes WHERE phone_e164 = $1 AND expires_at < NOW()')) {
      const [phone] = values as [string];
      const now = Date.now();
      this.otps = this.otps.filter((o) => !(o.phone_e164 === phone && o.expires_at.getTime() < now));
      return { rows: [], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql === 'SELECT PostGIS_Version() AS postgis_version') {
      return {
        rows: [{ postgis_version: '3.7 USE_GEOS=1' } as unknown as R],
        rowCount: 1,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('INSERT INTO otp_codes')) {
      const [phone, hash, expiresAt] = values as [string, string, string];
      this.otps.push({
        id: crypto.randomUUID(),
        phone_e164: phone,
        code_hash: hash,
        expires_at: new Date(expiresAt),
        attempts: 0,
        created_at: new Date(),
      });
      return { rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    if (sql.startsWith('SELECT id, phone_e164, code_hash, expires_at, attempts FROM otp_codes')) {
      const [phone] = values as [string];
      const matches = this.otps
        .filter((o) => o.phone_e164 === phone)
        .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
      return {
        rows: matches.slice(0, 1) as unknown as R[],
        rowCount: matches.length ? 1 : 0,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('UPDATE otp_codes SET attempts = attempts + 1')) {
      const [id] = values as [string];
      const row = this.otps.find((o) => o.id === id);
      if (row) row.attempts += 1;
      return { rows: [], rowCount: row ? 1 : 0, command: 'UPDATE', oid: 0, fields: [] };
    }

    if (sql.startsWith('DELETE FROM otp_codes WHERE id = $1')) {
      const [id] = values as [string];
      const before = this.otps.length;
      this.otps = this.otps.filter((o) => o.id !== id);
      return { rows: [], rowCount: before - this.otps.length, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql.startsWith('DELETE FROM otp_codes')) {
      const [phone] = values as [string];
      this.otps = this.otps.filter((o) => o.phone_e164 !== phone);
      return { rows: [], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql.startsWith('INSERT INTO users')) {
      const [phone, fullName] = values as [string, string | null];
      let user = this.users.find((u) => u.phone_e164 === phone);
      if (!user) {
        user = {
          id: crypto.randomUUID(),
          phone_e164: phone,
          full_name: fullName,
          created_at: new Date(),
        };
        this.users.push(user);
      } else if (fullName) {
        user.full_name = fullName;
      }
      return { rows: [user as unknown as R], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    if (sql.startsWith('UPDATE users SET full_name = $1 WHERE id = $2')) {
      const [fullName, id] = values as [string, string];
      const user = this.users.find((u) => u.id === id);
      if (user) {
        user.full_name = fullName;
      }
      return {
        rows: (user ? [user] : []) as unknown as R[],
        rowCount: user ? 1 : 0,
        command: 'UPDATE',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('SELECT id, phone_e164, full_name, created_at FROM users')) {
      const [id] = values as [string];
      const user = this.users.find((u) => u.id === id);
      return {
        rows: (user ? [user] : []) as unknown as R[],
        rowCount: user ? 1 : 0,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('SELECT id, phone_e164 FROM users WHERE id = $1')) {
      const [id] = values as [string];
      const user = this.users.find((u) => u.id === id);
      return {
        rows: (user ? [{ id: user.id, phone_e164: user.phone_e164 }] : []) as unknown as R[],
        rowCount: user ? 1 : 0,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('SELECT photo_path, photo_urls FROM listings WHERE owner_id = $1')) {
      const [ownerId] = values as [string];
      const rows = this.listings
        .filter((l) => l.owner_id === ownerId)
        .map((l) => ({ photo_path: l.photo_path, photo_urls: l.photo_urls }));
      return { rows: rows as unknown as R[], rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] };
    }

    if (sql.startsWith('DELETE FROM call_logs WHERE listing_id = $1')) {
      const [listingId] = values as [string];
      this.callLogs = this.callLogs.filter((c) => c.listing_id !== listingId);
      return { rows: [], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql.startsWith('DELETE FROM call_logs')) {
      const [userId] = values as [string];
      const ownedListingIds = new Set(
        this.listings.filter((l) => l.owner_id === userId).map((l) => l.id),
      );
      this.callLogs = this.callLogs.filter(
        (c) => c.caller_id !== userId && !ownedListingIds.has(c.listing_id),
      );
      return { rows: [], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql.startsWith('DELETE FROM listings WHERE owner_id = $1')) {
      const [ownerId] = values as [string];
      this.listings = this.listings.filter((l) => l.owner_id !== ownerId);
      return { rows: [], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql.startsWith('DELETE FROM users WHERE id = $1')) {
      const [userId] = values as [string];
      this.users = this.users.filter((u) => u.id !== userId);
      return { rows: [], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql.includes('SELECT id, phash::text AS phash_text, image_phashes FROM listings WHERE owner_id <> $1')) {
      const [ownerId] = values as [string];
      const rows = this.listings
        .filter((l) => l.owner_id !== ownerId && (l.phash !== null || l.image_phashes.length > 0))
        .map((l) => ({
          id: l.id,
          phash_text: l.phash,
          image_phashes: l.image_phashes,
        }));
      return {
        rows: rows as unknown as R[],
        rowCount: rows.length,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('INSERT INTO listings')) {
      const [
        ownerId,
        category,
        listingPurpose,
        areaLabel,
        roadAccess,
        title,
        municipality,
        toleLandmark,
        description,
        rentPaisa,
        latitude,
        longitude,
        captureSource,
        photoPath,
        photoUrlsRaw,
        phash,
        phashPopcount,
        imagePhashesRaw,
        detailsRaw,
        waterSupply,
        hasInverter,
        hasBikeParking,
        curfewTime,
      ] = values as [
        string,
        'room_flat' | 'hostel' | 'house' | 'land',
        'rent' | 'sale',
        string | null,
        string | null,
        string,
        'Kathmandu' | 'Lalitpur' | 'Pokhara' | 'Bhaktapur' | 'Chitwan',
        string,
        string,
        number,
        number,
        number,
        'camera',
        string | null,
        string,
        string | null,
        number | null,
        string,
        string,
        '24_7' | 'scheduled' | 'tanker',
        boolean,
        boolean,
        string | null,
      ];
      const row: MemListing = {
        id: crypto.randomUUID(),
        owner_id: ownerId,
        category,
        listing_purpose: listingPurpose ?? 'rent',
        area_label: areaLabel ?? null,
        road_access: roadAccess ?? null,
        title,
        municipality,
        tole_landmark: toleLandmark,
        description,
        rent_paisa: String(rentPaisa),
        latitude,
        longitude,
        capture_source: captureSource,
        photo_path: photoPath,
        photo_urls: typeof photoUrlsRaw === 'string' ? JSON.parse(photoUrlsRaw) : [],
        phash,
        phash_popcount: phashPopcount,
        image_phashes: typeof imagePhashesRaw === 'string' ? JSON.parse(imagePhashesRaw) : [],
        details: typeof detailsRaw === 'string' ? JSON.parse(detailsRaw) : detailsRaw,
        water_supply: waterSupply ?? '24_7',
        has_inverter: Boolean(hasInverter),
        has_bike_parking: Boolean(hasBikeParking),
        curfew_time: curfewTime ?? null,
        is_rented: false,
        created_at: new Date(),
        updated_at: new Date(),
      };
      this.listings.push(row);
      return { rows: [row as unknown as R], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    if (sql.includes('AS total_count') && sql.includes('AS latest_created_at')) {
      const available = this.listings
        .filter((l) => !l.is_rented)
        .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
      const newest = available[0] ?? null;
      return {
        rows: [
          {
            total_count: available.length,
            latest_created_at: newest ? newest.created_at : null,
            latest_id: newest ? newest.id : null,
          } as unknown as R,
        ],
        rowCount: 1,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.includes('AS new_count FROM listings')) {
      const [since] = values as [string];
      const sinceMs = new Date(since).getTime();
      const count = this.listings.filter(
        (l) => !l.is_rented && l.created_at.getTime() > sinceMs,
      ).length;
      return {
        rows: [{ new_count: count } as unknown as R],
        rowCount: 1,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('SELECT PERCENTILE_CONT(0.5)')) {
      const [municipality, category] = values as [string, string];
      return {
        rows: [{ median_rent_paisa: this.medianFor(municipality, category) } as unknown as R],
        rowCount: 1,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('SELECT id FROM listings WHERE id = $1')) {
      const [id] = values as [string];
      const found = this.listings.find((l) => l.id === id);
      return {
        rows: found ? ([{ id: found.id }] as unknown as R[]) : [],
        rowCount: found ? 1 : 0,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.includes('FROM saved_listings s JOIN listings l ON l.id = s.listing_id')) {
      const [userId] = values as [string];
      const rows = this.savedListings
        .filter((s) => s.user_id === userId)
        .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
        .map((s) => this.listings.find((l) => l.id === s.listing_id))
        .filter((l): l is MemListing => Boolean(l))
        .map((l) => {
          const owner = this.users.find((u) => u.id === l.owner_id)!;
          return {
            ...l,
            owner_phone_e164: owner.phone_e164,
            median_rent_paisa: this.medianFor(l.municipality, l.category),
            distance_meters: null,
          };
        });
      return { rows: rows as unknown as R[], rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] };
    }

    if (sql.startsWith('INSERT INTO saved_listings (user_id, listing_id) SELECT $1, l.id')) {
      const [userId, candidateIds] = values as [string, string[]];
      for (const candidateId of candidateIds) {
        const listingExists = this.listings.some((l) => l.id === candidateId);
        const alreadySaved = this.savedListings.some(
          (s) => s.user_id === userId && s.listing_id === candidateId,
        );
        if (listingExists && !alreadySaved) {
          this.savedListings.push({
            user_id: userId,
            listing_id: candidateId,
            created_at: new Date(),
          });
        }
      }
      return { rows: [], rowCount: 0, command: 'INSERT', oid: 0, fields: [] };
    }

    if (sql.startsWith('INSERT INTO saved_listings (user_id, listing_id) VALUES ($1, $2)')) {
      const [userId, listingId] = values as [string, string];
      const alreadySaved = this.savedListings.some(
        (s) => s.user_id === userId && s.listing_id === listingId,
      );
      if (!alreadySaved) {
        this.savedListings.push({
          user_id: userId,
          listing_id: listingId,
          created_at: new Date(),
        });
      }
      return { rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    if (sql.startsWith('SELECT listing_id FROM saved_listings WHERE user_id = $1')) {
      const [userId] = values as [string];
      const rows = this.savedListings
        .filter((s) => s.user_id === userId)
        .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
        .map((s) => ({ listing_id: s.listing_id }));
      return { rows: rows as unknown as R[], rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] };
    }

    if (sql.startsWith('DELETE FROM saved_listings WHERE user_id = $1 AND listing_id = $2')) {
      const [userId, listingId] = values as [string, string];
      const before = this.savedListings.length;
      this.savedListings = this.savedListings.filter(
        (s) => !(s.user_id === userId && s.listing_id === listingId),
      );
      return { rows: [], rowCount: before - this.savedListings.length, command: 'DELETE', oid: 0, fields: [] };
    }

    if (sql.startsWith('SELECT id, owner_id, municipality, category, tole_landmark, details FROM listings WHERE id = $1')) {
      const [id] = values as [string];
      const found = this.listings.find((l) => l.id === id);
      if (!found) return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
      return {
        rows: [
          {
            id: found.id,
            owner_id: found.owner_id,
            municipality: found.municipality,
            category: found.category,
            tole_landmark: found.tole_landmark,
            details: found.details,
          } as unknown as R,
        ],
        rowCount: 1,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('UPDATE listings SET')) {
      const id = values[values.length - 2] as string;
      const ownerId = values[values.length - 1] as string;
      const listing = this.listings.find((l) => l.id === id && l.owner_id === ownerId);
      if (!listing) return { rows: [], rowCount: 0, command: 'UPDATE', oid: 0, fields: [] };

      const setClause = sql.slice('UPDATE listings SET '.length, sql.indexOf(' WHERE '));
      const parts = setClause.split(',').map((p) => p.trim());
      for (const part of parts) {
        const match = /^([a-z_]+)\s*=\s*\$(\d+)/.exec(part);
        if (!match) continue;
        const col = match[1];
        const paramIdx = Number(match[2]) - 1;
        const val = values[paramIdx];
        if (col === 'title') listing.title = String(val);
        else if (col === 'listing_purpose') listing.listing_purpose = val as 'rent' | 'sale';
        else if (col === 'area_label') {
          listing.area_label = val === null ? null : String(val);
        } else if (col === 'road_access') {
          listing.road_access = val === null ? null : String(val);
        }
        else if (col === 'rent_paisa') listing.rent_paisa = String(val);
        else if (col === 'description') listing.description = String(val);
        else if (col === 'details') {
          listing.details = typeof val === 'string' ? JSON.parse(val) : val;
        } else if (col === 'tole_landmark') listing.tole_landmark = String(val);
        else if (col === 'is_rented') listing.is_rented = Boolean(val);
        else if (col === 'water_supply') listing.water_supply = val as MemListing['water_supply'];
        else if (col === 'has_inverter') listing.has_inverter = Boolean(val);
        else if (col === 'has_bike_parking') listing.has_bike_parking = Boolean(val);
        else if (col === 'curfew_time') {
          listing.curfew_time = val === null ? null : String(val);
        }
      }
      listing.updated_at = new Date();
      return {
        rows: [listing as unknown as R],
        rowCount: 1,
        command: 'UPDATE',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('SELECT l.id, u.phone_e164, u.full_name FROM listings l JOIN users u ON l.owner_id = u.id WHERE l.id = $1')) {
      const [id] = values as [string];
      const row = this.listings.find((l) => l.id === id);
      if (!row) return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
      const owner = this.users.find((u) => u.id === row.owner_id)!;
      return {
        rows: [{ id: row.id, phone_e164: owner.phone_e164, full_name: owner.full_name } as unknown as R],
        rowCount: 1,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('SELECT l.id, u.phone_e164 FROM listings l JOIN users u ON u.id = l.owner_id WHERE l.id = $1')) {
      const [id] = values as [string];
      const row = this.listings.find((l) => l.id === id);
      if (!row) return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
      const owner = this.users.find((u) => u.id === row.owner_id)!;
      return {
        rows: [{ id: row.id, phone_e164: owner.phone_e164 } as unknown as R],
        rowCount: 1,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.includes('FROM listings l JOIN users u ON u.id = l.owner_id') && sql.includes('WHERE l.id = $1')) {
      const id = values[0] as string;
      const row = this.listings.find((l) => l.id === id);
      if (!row) return { rows: [], rowCount: 0, command: 'SELECT', oid: 0, fields: [] };
      const owner = this.users.find((u) => u.id === row.owner_id)!;
      const distanceMeters =
        values.length >= 3
          ? haversineDistanceMeters(
              row.latitude,
              row.longitude,
              values[2] as number,
              values[1] as number,
            )
          : null;
      return {
        rows: [
          {
            ...row,
            owner_phone_e164: owner.phone_e164,
            median_rent_paisa: this.medianFor(row.municipality, row.category),
            distance_meters: distanceMeters,
          } as unknown as R,
        ],
        rowCount: 1,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.includes('FROM listings l JOIN users u ON u.id = l.owner_id') && sql.includes('WHERE l.owner_id = $1')) {
      const [ownerId] = values as [string];
      const rows = this.listings
        .filter((l) => l.owner_id === ownerId)
        .map((l) => {
          const owner = this.users.find((u) => u.id === l.owner_id)!;
          return {
            ...l,
            owner_phone_e164: owner.phone_e164,
            median_rent_paisa: this.medianFor(l.municipality, l.category),
            distance_meters: null,
          };
        });
      return { rows: rows as unknown as R[], rowCount: rows.length, command: 'SELECT', oid: 0, fields: [] };
    }

    if (sql.includes('FROM listings l JOIN users u ON u.id = l.owner_id')) {
      // Parse dynamic query parameters in order
      let idx = 0;
      let campusLng: number | null = null;
      let campusLat: number | null = null;
      let maxMeters: number | null = null;

      if (sql.includes('ST_Distance(')) {
        campusLng = values[idx++] as number;
        campusLat = values[idx++] as number;
      }
      if (sql.includes('ST_DWithin(')) {
        maxMeters = values[idx++] as number;
      }
      const waterSupplyFilter = sql.includes('l.water_supply = $')
        ? (values[idx++] as string)
        : undefined;
      const hasInverterFilter = sql.includes('l.has_inverter = TRUE');
      const hasBikeParkingFilter = sql.includes('l.has_bike_parking = TRUE');
      const noCurfewFilter = sql.includes("LOWER(l.curfew_time) = 'no curfew'");
      const category = sql.includes('l.category = $') ? (values[idx++] as string) : undefined;
      const listingPurpose = sql.includes('l.listing_purpose = $')
        ? (values[idx++] as string)
        : undefined;
      const municipality = sql.includes('l.municipality = $') ? (values[idx++] as string) : undefined;
      const maxRentPaisa = sql.includes('l.rent_paisa <= $') ? (values[idx++] as number) : undefined;
      const qPattern = sql.includes('l.title ILIKE $')
        ? (values[idx++] as string).slice(1, -1).toLowerCase()
        : undefined;

      const filtered = this.listings
        .map((l) => {
          const owner = this.users.find((u) => u.id === l.owner_id)!;
          const dist =
            campusLat !== null && campusLng !== null
              ? Math.round(haversineDistanceMeters(l.latitude, l.longitude, campusLat, campusLng))
              : null;
          return {
            ...l,
            owner_phone_e164: owner.phone_e164,
            median_rent_paisa: this.medianFor(l.municipality, l.category),
            distance_meters: dist,
          };
        })
        .filter((item) => {
          if (sql.includes('l.is_rented = FALSE') && item.is_rented) {
            return false;
          }
          if (sql.includes('l.is_rented = FALSE') && item.is_rented) {
            return false;
          }
          if (waterSupplyFilter && item.water_supply !== waterSupplyFilter) {
            return false;
          }
          if (hasInverterFilter && !item.has_inverter) {
            return false;
          }
          if (hasBikeParkingFilter && !item.has_bike_parking) {
            return false;
          }
          if (
            noCurfewFilter &&
            item.curfew_time !== null &&
            item.curfew_time.toLowerCase() !== 'no curfew'
          ) {
            return false;
          }
          if (maxMeters !== null && (item.distance_meters === null || item.distance_meters > maxMeters)) {
            return false;
          }
          if (category && item.category !== category) return false;
          if (listingPurpose && item.listing_purpose !== listingPurpose) return false;
          if (municipality && item.municipality !== municipality) return false;
          if (maxRentPaisa !== undefined && Number.parseInt(item.rent_paisa, 10) > maxRentPaisa) {
            return false;
          }
          if (
            qPattern &&
            !item.title.toLowerCase().includes(qPattern) &&
            !item.tole_landmark.toLowerCase().includes(qPattern)
          ) {
            return false;
          }
          return true;
        });

      if (sql.includes('ORDER BY distance_meters ASC')) {
        filtered.sort(
          (a, b) =>
            (a.distance_meters ?? Number.MAX_SAFE_INTEGER) -
              (b.distance_meters ?? Number.MAX_SAFE_INTEGER) ||
            b.created_at.getTime() - a.created_at.getTime(),
        );
      } else {
        filtered.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
      }

      return {
        rows: filtered as unknown as R[],
        rowCount: filtered.length,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('INSERT INTO call_logs')) {
      const [listingId, callerId] = values as [string, string];
      this.callLogs.push({
        id: crypto.randomUUID(),
        listing_id: listingId,
        caller_id: callerId,
        created_at: new Date(),
      });
      return { rows: [], rowCount: 1, command: 'INSERT', oid: 0, fields: [] };
    }

    if (sql.startsWith('SELECT id, owner_id, photo_path, photo_urls FROM listings WHERE id = $1')) {
      const [id] = values as [string];
      const row = this.listings.find((l) => l.id === id);
      return {
        rows: (row ? [row] : []) as unknown as R[],
        rowCount: row ? 1 : 0,
        command: 'SELECT',
        oid: 0,
        fields: [],
      };
    }

    if (sql.startsWith('DELETE FROM listings WHERE id = $1 AND owner_id = $2')) {
      const [id, ownerId] = values as [string, string];
      this.listings = this.listings.filter((l) => !(l.id === id && l.owner_id === ownerId));
      return { rows: [], rowCount: 1, command: 'DELETE', oid: 0, fields: [] };
    }

    throw new Error(`Unhandled SQL in test DB: ${sql}`);
  }
}

async function createPatternImageBase64(
  mode: 'gradient' | 'checker' | 'stripes' | 'rings' | 'waves',
): Promise<string> {
  const width = 64;
  const height = 64;
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      let val = 0;
      if (mode === 'gradient') {
        val = Math.floor(((x + y) / (width + height)) * 255);
      } else if (mode === 'checker') {
        val = ((Math.floor(x / 8) + Math.floor(y / 8)) % 2) * 220 + 20;
      } else if (mode === 'stripes') {
        val = Math.floor(((Math.sin(x * 0.45) + 1) * 0.5) * 240);
      } else if (mode === 'rings') {
        const dx = x - 32;
        const dy = y - 32;
        val = Math.floor(((Math.sin(Math.sqrt(dx * dx + dy * dy) * 0.6) + 1) * 0.5) * 240);
      } else {
        val = Math.floor(((Math.cos(y * 0.35 + x * 0.15) + 1) * 0.5) * 240);
      }
      raw[idx] = val;
      raw[idx + 1] = val;
      raw[idx + 2] = val;
    }
  }
  const jpeg = await sharp(raw, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 85 })
    .toBuffer();
  return jpeg.toString('base64');
}

test('GharKhoj API full MVP + anti-fraud + college commute flow', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-uploads-'));
  const db = new InMemoryDb();
  const env: AppEnv = {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 3001,
    DATABASE_URL: 'postgres://test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'gharkhoj-test-secret-at-least-16-chars',
    CORS_ORIGINS: '*',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };

  const { app } = await buildApp(env, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(3, 60_000),
  });

  try {
    // 1. Health + PostGIS version
    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(healthRes.statusCode, 200);
    assert.equal(healthRes.json().service, 'gharkhoj-api');
    assert.equal(healthRes.json().status, 'ok');
    assert.ok(healthRes.json().postgisVersion);

    // 2. Reject invalid Nepali phone
    const badPhoneRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+8801712345678' },
    });
    assert.equal(badPhoneRes.statusCode, 400);

    // 3. Request OTP & verify owner 1 (plus 60s cooldown check)
    const otp1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/otp/request',
      payload: { phoneE164: '+9779812345678' },
    });
    assert.equal(otp1Res.statusCode, 200);
    assert.equal(otp1Res.json().retryAfterSeconds, 60);
    const otp1 = otp1Res.json().devOtp as string;

    // Immediate second request with alternate format (without +977) must STILL hit 429 OTP_COOLDOWN
    const cooldownRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/otp/request',
      payload: { phoneE164: '9812345678' },
    });
    assert.equal(cooldownRes.statusCode, 429);
    assert.equal(cooldownRes.json().error, 'OTP_COOLDOWN');
    assert.ok(
      typeof cooldownRes.json().retryAfterSeconds === 'number' &&
        cooldownRes.json().retryAfterSeconds > 0 &&
        cooldownRes.json().retryAfterSeconds <= 60,
    );

    // 3b. Brute-force lockout test on separate phone (5 wrong attempts lock out the OTP)
    const lockPhone = '+9779800000999';
    const lockOtpRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/otp/request',
      payload: { phoneE164: lockPhone },
    });
    const lockValidOtp = lockOtpRes.json().devOtp as string;
    const wrongOtp = lockValidOtp === '000000' ? '111111' : '000000';
    for (let attempt = 1; attempt <= 4; attempt++) {
      const badTry = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/verify-otp',
        payload: { phoneE164: lockPhone, code: wrongOtp },
      });
      assert.equal(badTry.statusCode, 401);
    }
    const fifthBadTry = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phoneE164: lockPhone, code: wrongOtp },
    });
    assert.equal(fifthBadTry.statusCode, 429);
    const blockedValidTry = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phoneE164: lockPhone, code: lockValidOtp },
    });
    assert.equal(blockedValidTry.statusCode, 429);

    const verify1 = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phoneE164: '+9779812345678', code: otp1, fullName: 'Owner One' },
    });
    assert.equal(verify1.statusCode, 200);
    const owner1Token = verify1.json().token as string;
    assert.equal(verify1.json().user.maskedPhone, '98********');
    assert.equal(verify1.json().user.phoneMasked, '98********');
    assert.equal(verify1.json().user.fullName, 'Owner One');

    const meBeforePatch = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${owner1Token}` },
    });
    assert.equal(meBeforePatch.statusCode, 200);
    assert.equal(meBeforePatch.json().fullName, 'Owner One');

    const patchNameRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${owner1Token}` },
      payload: { fullName: 'Aarav Shrestha' },
    });
    assert.equal(patchNameRes.statusCode, 200);
    assert.equal(patchNameRes.json().user.fullName, 'Aarav Shrestha');
    assert.equal(patchNameRes.json().user.phoneMasked, '98********');

    const meAfterPatch = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${owner1Token}` },
    });
    assert.equal(meAfterPatch.statusCode, 200);
    assert.equal(meAfterPatch.json().fullName, 'Aarav Shrestha');

    // 4. Create listing near Pulchowk Campus with 3 distinct live photos + reject >5 or duplicate shots
    const gradientPhotoBase64 = await createPatternImageBase64('gradient');
    const checkerPhotoBase64 = await createPatternImageBase64('checker');
    const stripesPhotoBase64 = await createPatternImageBase64('stripes');
    const ringsPhotoBase64 = await createPatternImageBase64('rings');
    const wavesPhotoBase64 = await createPatternImageBase64('waves');

    // 4a-0. Reject invalid/corrupt image data cleanly with 400 Bad Request
    const corruptPhotoRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${owner1Token}` },
      payload: {
        category: 'room_flat',
        title: 'Corrupt Image Room',
        municipality: 'Lalitpur',
        toleLandmark: 'Pulchowk',
        rentPaisa: 850000,
        latitude: 27.6825,
        longitude: 85.3195,
        captureSource: 'camera',
        photoUrls: ['not-a-valid-image-buffer-12345678'],
      },
    });
    assert.equal(corruptPhotoRes.statusCode, 400);

    // 4a. Reject > 5 photos with HTTP 400
    const tooManyPhotosRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${owner1Token}` },
      payload: {
        category: 'room_flat',
        title: 'Too Many Photos Room',
        municipality: 'Lalitpur',
        toleLandmark: 'Pulchowk',
        rentPaisa: 850000,
        latitude: 27.6825,
        longitude: 85.3195,
        captureSource: 'camera',
        photoUrls: [
          gradientPhotoBase64,
          checkerPhotoBase64,
          stripesPhotoBase64,
          ringsPhotoBase64,
          wavesPhotoBase64,
          gradientPhotoBase64,
        ],
      },
    });
    assert.equal(tooManyPhotosRes.statusCode, 400);

    // 4b. Reject intra-listing duplicate photos with HTTP 400
    const intraDuplicateRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${owner1Token}` },
      payload: {
        category: 'room_flat',
        title: 'Duplicate Angle Room',
        municipality: 'Lalitpur',
        toleLandmark: 'Pulchowk',
        rentPaisa: 850000,
        latitude: 27.6825,
        longitude: 85.3195,
        captureSource: 'camera',
        photoUrls: [gradientPhotoBase64, gradientPhotoBase64],
      },
    });
    assert.equal(intraDuplicateRes.statusCode, 400);

    // 4c. Create listing with 3 distinct photos
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${owner1Token}` },
      payload: {
        category: 'room_flat',
        title: 'Sunny Single Room near Pulchowk Gate',
        municipality: 'Lalitpur',
        toleLandmark: 'Pulchowk Ward 3',
        description: '24/7 water and solar backup',
        rentPaisa: 850000,
        latitude: 27.6825,
        longitude: 85.3195,
        captureSource: 'camera',
        photoUrls: [gradientPhotoBase64, stripesPhotoBase64, ringsPhotoBase64],
        details: {
          roomCount: '1 Single Room',
          washroomType: 'Attached Washroom',
          waterFacility: '24/7 Water Supply',
          floorOrMeals: '1st Floor',
          amenities: ['Bike Parking', 'Solar / Inverter Backup'],
          secondaryAddress: 'Pulchowk Ward 3, House #12',
          houseRules: 'Gate closes at 10 PM.',
        },
      },
    });
    assert.equal(createRes.statusCode, 201);
    const created = createRes.json();
    assert.equal(created.maskedPhone, '98********');
    assert.equal(created.priceSignal, 'fair_price');
    assert.equal(created.photoUrls.length, 3);
    assert.equal(created.photoUrl, created.photoUrls[0]);
    assert.equal(created.details.roomCount, '1 Single Room');
    assert.equal(created.details.washroomType, 'Attached Washroom');
    assert.equal(created.details.secondaryAddress, 'Pulchowk Ward 3, House #12');
    assert.deepEqual(created.details.amenities, ['Bike Parking', 'Solar / Inverter Backup']);

    const storedFilename = path.basename(created.photoUrl);
    await access(path.join(uploadDir, storedFilename));

    // Simulate ephemeral Render disk wipe: remove file from disk and ensure /uploads still serves from PostgreSQL media_blobs
    await rm(path.join(uploadDir, storedFilename));
    const recoveredMediaRes = await app.inject({
      method: 'GET',
      url: `/uploads/${storedFilename}`,
    });
    assert.equal(recoveredMediaRes.statusCode, 200);
    assert.match(String(recoveredMediaRes.headers['content-type']), /^image\/jpeg/);
    assert.ok(recoveredMediaRes.rawPayload.byteLength > 100);

    // 5. Verify second user + duplicate pHash rejection (409 Conflict) even when hidden as photo #2
    const otp2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779711112222' },
    });
    const verify2 = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phoneE164: '+9779711112222', code: otp2Res.json().devOtp },
    });
    const user2Token = verify2.json().token as string;

    const duplicatePhotoRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${user2Token}` },
      payload: {
        category: 'room_flat',
        title: 'Broker Reposted Room',
        municipality: 'Lalitpur',
        toleLandmark: 'Jhamsikhel',
        rentPaisa: 900000,
        latitude: 27.684,
        longitude: 85.31,
        captureSource: 'camera',
        photoUrls: [wavesPhotoBase64, ringsPhotoBase64],
      },
    });
    assert.equal(duplicatePhotoRes.statusCode, 409);
    assert.match(duplicatePhotoRes.json().error, /Duplicate room photo/);

    // 6. Distant listing in Dhulikhel with distinct photo + lower price check
    const kuListingRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${user2Token}` },
      payload: {
        category: 'room_flat',
        title: 'Cheap Room in Dhulikhel',
        municipality: 'Lalitpur',
        toleLandmark: 'Dhulikhel Bazar',
        rentPaisa: 300000,
        latitude: 27.6195,
        longitude: 85.5386,
        captureSource: 'camera',
        photoBase64: checkerPhotoBase64,
      },
    });
    assert.equal(kuListingRes.statusCode, 201);
    assert.equal(kuListingRes.json().priceSignal, 'unusually_low');

    // 7. Campus walk-time filter (campus=pulchowk & maxWalkMinutes=10) excludes Dhulikhel listing
    const nearPulchowk = await app.inject({
      method: 'GET',
      url: '/api/v1/listings?campus=pulchowk&maxWalkMinutes=10&q=Pulchowk',
    });
    assert.equal(nearPulchowk.statusCode, 200, nearPulchowk.body);
    const items = nearPulchowk.json().items;
    assert.equal(items.length, 1);
    assert.equal(items[0].id, created.id);
    assert.ok(items[0].estimatedWalkMinutes > 0 && items[0].estimatedWalkMinutes <= 10);
    assert.equal(nearPulchowk.body.includes('9812345678'), false);

    // 8. Call owner & delete protection
    const callRes = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${created.id}/call`,
      headers: { authorization: `Bearer ${user2Token}` },
    });
    assert.equal(callRes.statusCode, 200);
    assert.deepEqual(callRes.json(), {
      dialUri: 'tel:+9779812345678',
      maskedPhone: '98********',
    });

    const forbiddenDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/listings/${created.id}`,
      headers: { authorization: `Bearer ${user2Token}` },
    });
    assert.equal(forbiddenDelete.statusCode, 403);

    const corsPreflight = await app.inject({
      method: 'OPTIONS',
      url: `/api/v1/listings/${created.id}`,
      headers: {
        origin: 'https://gharkhoj-client.vercel.app',
        'access-control-request-method': 'DELETE',
        'access-control-request-headers': 'authorization',
      },
    });
    assert.ok(corsPreflight.statusCode === 204 || corsPreflight.statusCode === 200);
    assert.match(String(corsPreflight.headers['access-control-allow-methods']), /DELETE/);

    const ownerDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/listings/${created.id}`,
      headers: { authorization: `Bearer ${owner1Token}` },
    });
    assert.equal(ownerDelete.statusCode, 200);
    assert.deepEqual(ownerDelete.json(), { deleted: true, id: created.id });
    await assert.rejects(() => access(path.join(uploadDir, storedFilename)));

    const listAfterDelete = await app.inject({
      method: 'GET',
      url: '/api/v1/listings',
    });
    assert.equal(listAfterDelete.statusCode, 200);
    assert.equal(
      listAfterDelete.json().items.some((item: { id: string }) => item.id === created.id),
      false,
    );

    // 9. DELETE /api/v1/auth/me cascading deletion (user, listings, photos, call logs)
    const kuStoredFilename = path.basename(kuListingRes.json().photoUrl);
    await access(path.join(uploadDir, kuStoredFilename));

    const deleteAccountRes = await app.inject({
      method: 'DELETE',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${user2Token}` },
    });
    assert.equal(deleteAccountRes.statusCode, 200);
    assert.equal(deleteAccountRes.json().deleted, true);

    await assert.rejects(() => access(path.join(uploadDir, kuStoredFilename)));
    assert.equal(db.listings.some((l) => l.id === kuListingRes.json().id), false);
    assert.equal(db.callLogs.length, 0);

    const meAfterDelete = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${user2Token}` },
    });
    assert.equal(meAfterDelete.statusCode, 404);

    // 10. Cloud DATABASE_URL sslmode=require configuration check
    const sslPoolCfg = buildPgPoolConfig('postgres://user:pass@db.example.com/gharkhoj?sslmode=require');
    assert.deepEqual(sslPoolCfg.ssl, { rejectUnauthorized: false });
    assert.equal(sslPoolCfg.connectionString, 'postgres://user:pass@db.example.com/gharkhoj');

    // 11. Production JWT secret enforcement, CORS origin checks & default list query limit
    assert.throws(() => loadEnv({ NODE_ENV: 'production' }), /JWT_SECRET/);
    assert.equal(isAllowedOrigin(undefined, '*', 'production'), true);
    assert.equal(isAllowedOrigin('https://gharkhoj-client.vercel.app', '*', 'production'), true);
    assert.equal(isAllowedOrigin('http://localhost:8081', '*', 'production'), true);
    assert.equal(isAllowedOrigin('https://evil.example.com', '*', 'production'), false);
    assert.equal(parseCorsOrigin('*'), true);
    assert.deepEqual(
      parseCorsOrigin('https://gharkhoj.vercel.app, http://localhost:8081'),
      ['https://gharkhoj.vercel.app', 'http://localhost:8081'],
    );
    assert.equal(ListListingsQuerySchema.parse({}).limit, 50);

    // Unused helper reference check
    assert.ok(maxStraightLineMetersForWalk(10) > 500);
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});

test('Production OTP request falls back gracefully to demo mode when WhatsApp keys are unset', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-prod-otp-'));
  const db = new InMemoryDb();
  const prodEnv: AppEnv = {
    NODE_ENV: 'production',
    HOST: '127.0.0.1',
    PORT: 3001,
    DATABASE_URL: 'postgres://test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'production-secret-key-with-more-than-32-chars',
    CORS_ORIGINS: 'https://gharkhoj-client.vercel.app',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };

  const { app } = await buildApp(prodEnv, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(3, 60_000),
  });

  try {
    const reqRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779801122334' },
    });
    assert.equal(reqRes.statusCode, 200, reqRes.body);
    const reqBody = reqRes.json();
    assert.equal(reqBody.ok, true);
    assert.equal(reqBody.deliveryMode, 'demo');
    assert.equal(reqBody.retryAfterSeconds, 60);
    assert.match(String(reqBody.demoOtp), /^\d{6}$/);
    assert.equal(reqBody.devOtp, undefined);

    const cooldownRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '9801122334' },
    });
    assert.equal(cooldownRes.statusCode, 429);
    assert.equal(cooldownRes.json().error, 'OTP_COOLDOWN');

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        phoneE164: '+9779801122334',
        code: reqBody.demoOtp,
        fullName: 'Sandbox Evaluator',
      },
    });
    assert.equal(verifyRes.statusCode, 200, verifyRes.body);
    assert.ok(verifyRes.json().token);
    assert.equal(verifyRes.json().user.maskedPhone, '98********');
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});

test('saved shortlist save, guest sync, list saved, and unsave flow works', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-saved-'));
  const db = new InMemoryDb();
  const env: AppEnv = {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 3001,
    DATABASE_URL: 'postgres://test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'gharkhoj-test-secret-at-least-16-chars',
    CORS_ORIGINS: '*',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };

  const { app } = await buildApp(env, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(3, 60_000),
  });

  try {
    const otpReq = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779841223344' },
    });
    assert.equal(otpReq.statusCode, 200, otpReq.body);
    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        phoneE164: '+9779841223344',
        code: otpReq.json().devOtp as string,
      },
    });
    assert.equal(verifyRes.statusCode, 200, verifyRes.body);
    const token = verifyRes.json().token as string;
    const photo1 = await createPatternImageBase64('rings');
    const photo2 = await createPatternImageBase64('waves');

    const createOne = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'room_flat',
        title: 'Bright Single Room near Pulchowk',
        municipality: 'Lalitpur',
        toleLandmark: 'Pulchowk Gate',
        description: 'Quiet single room with Wi-Fi and attached balcony.',
        rentPaisa: 1200000,
        latitude: 27.6805,
        longitude: 85.3185,
        captureSource: 'camera',
        photoBase64: photo1,
        details: { amenities: ['wifi', 'balcony'] },
      },
    });
    assert.equal(createOne.statusCode, 201, createOne.body);
    const listingOneId = createOne.json().id as string;

    const createTwo = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'hostel',
        title: 'Himalaya Student Hostel',
        municipality: 'Kathmandu',
        toleLandmark: 'Thapathali',
        description: 'Shared dorm near IOE Thapathali campus.',
        rentPaisa: 950000,
        latitude: 27.6938,
        longitude: 85.3193,
        captureSource: 'camera',
        photoBase64: photo2,
        details: { amenities: ['wifi'] },
      },
    });
    assert.equal(createTwo.statusCode, 201, createTwo.body);
    const listingTwoId = createTwo.json().id as string;

    // 1. Save listing 1
    const saveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${listingOneId}/save`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(saveRes.statusCode, 200, saveRes.body);
    assert.deepEqual(saveRes.json(), { saved: true, listingId: listingOneId });

    // 2. Saving nonexistent listing returns 404
    const saveMissing = await app.inject({
      method: 'POST',
      url: `/api/v1/listings/${crypto.randomUUID()}/save`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(saveMissing.statusCode, 404);

    // 3. Sync guest IDs (listing 2 + nonexistent UUID + duplicate listing 1)
    const syncRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings/saved/sync',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        listingIds: [listingOneId, listingTwoId, crypto.randomUUID()],
      },
    });
    assert.equal(syncRes.statusCode, 200, syncRes.body);
    const syncedIds = syncRes.json().savedIds as string[];
    assert.equal(syncedIds.length, 2);
    assert.ok(syncedIds.includes(listingOneId));
    assert.ok(syncedIds.includes(listingTwoId));

    // 4. Fetch GET /api/v1/listings/saved (verifying route order doesn't hit /listings/:id)
    const savedListRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings/saved',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(savedListRes.statusCode, 200, savedListRes.body);
    const savedBody = savedListRes.json();
    assert.equal(savedBody.listings.length, 2);
    assert.equal(savedBody.savedIds.length, 2);

    // 5. Unsave listing 1
    const unsaveRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/listings/${listingOneId}/save`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(unsaveRes.statusCode, 200, unsaveRes.body);
    assert.deepEqual(unsaveRes.json(), { saved: false, listingId: listingOneId });

    const afterUnsaveRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings/saved',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(afterUnsaveRes.statusCode, 200);
    assert.deepEqual(afterUnsaveRes.json().savedIds, [listingTwoId]);
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});

test('GET /api/v1/listings/:id/contact requires auth and reveals owner contact when authenticated', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-contact-'));
  const db = new InMemoryDb();
  const env: AppEnv = {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 3001,
    DATABASE_URL: 'postgres://test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'gharkhoj-test-secret-at-least-16-chars',
    CORS_ORIGINS: '*',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };

  const { app } = await buildApp(env, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(5, 60_000),
  });

  try {
    // Owner signs in with full name
    const otpReq = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779851122334' },
    });
    assert.equal(otpReq.statusCode, 200);
    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        phoneE164: '+9779851122334',
        code: otpReq.json().devOtp as string,
        fullName: 'Sita Sharma',
      },
    });
    assert.equal(verifyRes.statusCode, 200);
    const token = verifyRes.json().token as string;

    const photo = await createPatternImageBase64('checker');
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'room_flat',
        title: 'Sunlit Room near Patan Dhoka',
        municipality: 'Lalitpur',
        toleLandmark: 'Patan Dhoka',
        description: 'Spacious furnished room with 24/7 water.',
        rentPaisa: 1100000,
        latitude: 27.6775,
        longitude: 85.3202,
        captureSource: 'camera',
        photoBase64: photo,
        details: { amenities: ['wifi'] },
      },
    });
    assert.equal(createRes.statusCode, 201, createRes.body);
    const listingId = createRes.json().id as string;

    // 1. Public listing detail stays masked
    const publicDetailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/listings/${listingId}`,
    });
    assert.equal(publicDetailRes.statusCode, 200);
    assert.equal(publicDetailRes.json().maskedPhone, '98********');
    assert.equal(publicDetailRes.body.includes('9851122334'), false);

    // 2. Unauthenticated contact reveal returns 401
    const unauthRes = await app.inject({
      method: 'GET',
      url: `/api/v1/listings/${listingId}/contact`,
    });
    assert.equal(unauthRes.statusCode, 401);

    // 3. Authenticated contact reveal returns phoneE164, phoneDisplay, and ownerName
    const authRes = await app.inject({
      method: 'GET',
      url: `/api/v1/listings/${listingId}/contact`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(authRes.statusCode, 200, authRes.body);
    assert.deepEqual(authRes.json(), {
      listingId,
      ownerName: 'Sita Sharma',
      phoneE164: '+9779851122334',
      phoneDisplay: '+977 9851122334',
    });

    // 4. Nonexistent listing returns 404
    const notFoundRes = await app.inject({
      method: 'GET',
      url: `/api/v1/listings/${crypto.randomUUID()}/contact`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(notFoundRes.statusCode, 404);

    // 5. Invalid UUID returns 400
    const badIdRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings/not-a-uuid/contact',
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(badIdRes.statusCode, 400);
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});

test('GET /api/v1/listings supports PostGIS Near Me distance sorting and radiusKm filtering', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-near-me-'));
  const db = new InMemoryDb();
  const env: AppEnv = {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 3001,
    DATABASE_URL: 'postgres://test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'gharkhoj-test-secret-at-least-16-chars',
    CORS_ORIGINS: '*',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };

  const { app } = await buildApp(env, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(5, 60_000),
  });

  try {
    const otpReq = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779861122334' },
    });
    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        phoneE164: '+9779861122334',
        code: otpReq.json().devOtp as string,
      },
    });
    const token = verifyRes.json().token as string;

    const photoClose = await createPatternImageBase64('rings');
    const photoMid = await createPatternImageBase64('checker');
    const photoFar = await createPatternImageBase64('stripes');

    // Reference user point: Pulchowk Campus (27.6818, 85.3188)
    // 1. Far listing (~5.5 km north in Maharajgunj) created FIRST or LAST
    const farRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'room_flat',
        title: 'Far Maharajgunj Flat',
        municipality: 'Kathmandu',
        toleLandmark: 'Maharajgunj Chowk',
        description: 'North Kathmandu apartment.',
        rentPaisa: 1800000,
        latitude: 27.7365,
        longitude: 85.3302,
        captureSource: 'camera',
        photoBase64: photoFar,
        details: { amenities: ['wifi'] },
      },
    });
    assert.equal(farRes.statusCode, 201, farRes.body);

    // 2. Medium listing (~1.4 km away in Patan)
    const midRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'hostel',
        title: 'Medium Patan Hostel',
        municipality: 'Lalitpur',
        toleLandmark: 'Mangal Bazar',
        description: 'Convenient Lalitpur hostel.',
        rentPaisa: 1000000,
        latitude: 27.6732,
        longitude: 85.3256,
        captureSource: 'camera',
        photoBase64: photoMid,
        details: { amenities: ['wifi'] },
      },
    });
    assert.equal(midRes.statusCode, 201, midRes.body);

    // 3. Closest listing (~180 m from Pulchowk) created earliest or last, let's ensure distance order wins over created_at
    const closeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'room_flat',
        title: 'Nearest Pulchowk Studio',
        municipality: 'Lalitpur',
        toleLandmark: 'Pulchowk Gate',
        description: '2 mins from campus.',
        rentPaisa: 1100000,
        latitude: 27.6805,
        longitude: 85.3182,
        captureSource: 'camera',
        photoBase64: photoClose,
        details: { amenities: ['wifi'] },
      },
    });
    assert.equal(closeRes.statusCode, 201, closeRes.body);

    // 1. Validation: sending lat without lng returns 400
    const badCoordRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings?lat=27.6818',
    });
    assert.equal(badCoordRes.statusCode, 400);

    // 2. Baseline query without lat/lng returns distanceMeters: null
    const baselineRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings',
    });
    assert.equal(baselineRes.statusCode, 200);
    for (const item of baselineRes.json().items as Array<{ distanceMeters: number | null }>) {
      assert.equal(item.distanceMeters, null);
    }

    // 3. Near Me without radiusKm returns all 3 sorted nearest-first with integer distanceMeters
    const sortedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings?lat=27.6818&lng=85.3188',
    });
    assert.equal(sortedRes.statusCode, 200, sortedRes.body);
    const sortedItems = sortedRes.json().items as Array<{ title: string; distanceMeters: number }>;
    assert.equal(sortedItems.length, 3);
    assert.equal(sortedItems[0]?.title, 'Nearest Pulchowk Studio');
    assert.equal(sortedItems[1]?.title, 'Medium Patan Hostel');
    assert.equal(sortedItems[2]?.title, 'Far Maharajgunj Flat');
    assert.ok(sortedItems[0]!.distanceMeters < sortedItems[1]!.distanceMeters);
    assert.ok(sortedItems[1]!.distanceMeters < sortedItems[2]!.distanceMeters);
    assert.ok(sortedItems[0]!.distanceMeters < 500);

    // 4. Near Me with radiusKm=2 excludes the 5.5 km listing and keeps only rooms within 2 km
    const radiusRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings?lat=27.6818&lng=85.3188&radiusKm=2',
    });
    assert.equal(radiusRes.statusCode, 200, radiusRes.body);
    const radiusItems = radiusRes.json().items as Array<{ title: string; distanceMeters: number }>;
    assert.equal(radiusItems.length, 2);
    assert.equal(radiusItems[0]?.title, 'Nearest Pulchowk Studio');
    assert.equal(radiusItems[1]?.title, 'Medium Patan Hostel');
    assert.ok(radiusItems.every((item) => item.distanceMeters <= 2000));
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});

test('PATCH /api/v1/listings/:id updates editable details, toggles isRented visibility, and blocks non-owners or photo tampering', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-patch-'));
  const db = new InMemoryDb();
  const env: AppEnv = {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 3001,
    DATABASE_URL: 'postgres://test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'gharkhoj-test-secret-at-least-16-chars',
    CORS_ORIGINS: '*',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };

  const { app } = await buildApp(env, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(10, 60_000),
  });

  try {
    const ownerOtp = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779871122334' },
    });
    const ownerVerify = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phoneE164: '+9779871122334', code: ownerOtp.json().devOtp as string },
    });
    const ownerToken = ownerVerify.json().token as string;

    const otherOtp = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779881122334' },
    });
    const otherVerify = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: { phoneE164: '+9779881122334', code: otherOtp.json().devOtp as string },
    });
    const otherToken = otherVerify.json().token as string;

    const photo = await createPatternImageBase64('rings');
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {
        category: 'room_flat',
        title: 'Cozy Room in Jhamsikhel',
        municipality: 'Lalitpur',
        toleLandmark: 'Jhamsikhel Lane 2',
        description: 'Bright corner room.',
        rentPaisa: 1200000,
        latitude: 27.6798,
        longitude: 85.3112,
        captureSource: 'camera',
        photoBase64: photo,
        details: { amenities: ['wifi'], secondaryAddress: 'Jhamsikhel Lane 2' },
      },
    });
    assert.equal(createRes.statusCode, 201, createRes.body);
    const created = createRes.json() as {
      id: string;
      photoUrls: string[];
      isRented: boolean;
    };
    assert.equal(created.isRented, false);

    // 1. Non-owner is blocked with 403
    const forbiddenRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/listings/${created.id}`,
      headers: { authorization: `Bearer ${otherToken}` },
      payload: { title: 'Hijacked Room' },
    });
    assert.equal(forbiddenRes.statusCode, 403);

    // 2. Attempting to overwrite GPS coordinates or photoUrls returns 400 strict validation error
    const gpsTamperRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/listings/${created.id}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { latitude: 27.7, photoUrls: ['https://evil.example.com/fake.jpg'] },
    });
    assert.equal(gpsTamperRes.statusCode, 400);

    // 3. Empty PATCH body returns 400
    const emptyRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/listings/${created.id}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {},
    });
    assert.equal(emptyRes.statusCode, 400);

    // 4. Owner updates title, rentPaisa, secondaryAddress, description, and marks as rented
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/listings/${created.id}`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: {
        title: 'Renovated Room in Jhamsikhel',
        rentPaisa: 1350000,
        secondaryAddress: 'Beside Arun Thapa Chowk',
        description: 'Freshly painted with solar water.',
        isRented: true,
      },
    });
    assert.equal(patchRes.statusCode, 200, patchRes.body);
    const updated = patchRes.json();
    assert.equal(updated.title, 'Renovated Room in Jhamsikhel');
    assert.equal(updated.rentPaisa, 1350000);
    assert.equal(updated.details.secondaryAddress, 'Beside Arun Thapa Chowk');
    assert.equal(updated.toleLandmark, 'Beside Arun Thapa Chowk');
    assert.equal(updated.description, 'Freshly painted with solar water.');
    assert.equal(updated.isRented, true);
    assert.deepEqual(updated.photoUrls, created.photoUrls);

    // 5. Public GET /listings hides rented listing by default, reveals when ?includeRented=true
    const publicList = await app.inject({ method: 'GET', url: '/api/v1/listings' });
    assert.equal(publicList.statusCode, 200);
    assert.equal(
      publicList.json().items.some((item: { id: string }) => item.id === created.id),
      false,
    );

    const includeRentedList = await app.inject({
      method: 'GET',
      url: '/api/v1/listings?includeRented=true',
    });
    assert.equal(includeRentedList.statusCode, 200);
    assert.equal(
      includeRentedList.json().items.some((item: { id: string }) => item.id === created.id),
      true,
    );

    // 6. Direct GET /listings/:id and /listings/mine still return the rented listing
    const detailRes = await app.inject({ method: 'GET', url: `/api/v1/listings/${created.id}` });
    assert.equal(detailRes.statusCode, 200);
    assert.equal(detailRes.json().isRented, true);

    const mineRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings/mine',
      headers: { authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(mineRes.statusCode, 200);
    assert.equal(mineRes.json().items[0].isRented, true);
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});

test('Nepal Rental Essentials persist on create/patch and filter accurately in GET /api/v1/listings', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-essentials-'));
  const db = new InMemoryDb();
  const env: AppEnv = {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 3001,
    DATABASE_URL: 'postgres://test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'gharkhoj-test-secret-at-least-16-chars',
    CORS_ORIGINS: '*',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };

  const { app } = await buildApp(env, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(10, 60_000),
  });

  try {
    const otpReq = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779819988776' },
    });
    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        phoneE164: '+9779819988776',
        code: otpReq.json().devOtp as string,
      },
    });
    const token = verifyRes.json().token as string;

    const photoA = await createPatternImageBase64('rings');
    const photoB = await createPatternImageBase64('checker');

    const roomRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'room_flat',
        title: 'Flat with 24/7 Water & Inverter',
        municipality: 'Lalitpur',
        toleLandmark: 'Sanepa Height',
        description: 'Zero load-shedding impact.',
        rentPaisa: 1600000,
        latitude: 27.6845,
        longitude: 85.3088,
        captureSource: 'camera',
        photoBase64: photoA,
        waterSupply: '24_7',
        hasInverter: true,
        hasBikeParking: true,
        curfewTime: 'No Curfew',
        details: { amenities: ['Bike Parking'] },
      },
    });
    assert.equal(roomRes.statusCode, 201, roomRes.body);
    const room = roomRes.json();
    assert.equal(room.waterSupply, '24_7');
    assert.equal(room.hasInverter, true);
    assert.equal(room.hasBikeParking, true);
    assert.equal(room.curfewTime, 'No Curfew');

    const hostelRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'hostel',
        title: 'Boys Hostel with 9:30 PM Gate',
        municipality: 'Kathmandu',
        toleLandmark: 'Putalisadak',
        description: 'Disciplined student hostel.',
        rentPaisa: 1100000,
        latitude: 27.7031,
        longitude: 85.3229,
        captureSource: 'camera',
        photoBase64: photoB,
        waterSupply: 'scheduled',
        hasInverter: false,
        hasBikeParking: false,
        curfewTime: '9:30 PM',
        details: { amenities: ['Wi-Fi'] },
      },
    });
    assert.equal(hostelRes.statusCode, 201, hostelRes.body);

    const filterRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings?waterSupply=24_7&hasInverter=true&hasBikeParking=true&noCurfew=true',
    });
    assert.equal(filterRes.statusCode, 200, filterRes.body);
    assert.equal(filterRes.json().items.length, 1);
    assert.equal(filterRes.json().items[0].id, room.id);

    const scheduledRes = await app.inject({
      method: 'GET',
      url: '/api/v1/listings?waterSupply=scheduled',
    });
    assert.equal(scheduledRes.statusCode, 200);
    assert.equal(scheduledRes.json().items.length, 1);
    assert.equal(scheduledRes.json().items[0].curfewTime, '9:30 PM');

    const patchHostel = await app.inject({
      method: 'PATCH',
      url: `/api/v1/listings/${hostelRes.json().id}`,
      headers: { authorization: `Bearer ${token}` },
      payload: {
        waterSupply: 'tanker',
        hasInverter: true,
        curfewTime: '10:30 PM',
      },
    });
    assert.equal(patchHostel.statusCode, 200, patchHostel.body);
    assert.equal(patchHostel.json().waterSupply, 'tanker');
    assert.equal(patchHostel.json().hasInverter, true);
    assert.equal(patchHostel.json().curfewTime, '10:30 PM');
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});

test('Expired OTP returns 410 OTP_EXPIRED and purges the expired row', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-otp-expiry-'));
  const db = new InMemoryDb();
  const testEnv: AppEnv = {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 0,
    DATABASE_URL: 'postgres://localhost/test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'test-secret-minimum-16-chars',
    CORS_ORIGINS: 'http://localhost:8081',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };
  const { app } = await buildApp(testEnv, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(5, 60_000),
  });

  try {
    const reqRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779812340000' },
    });
    assert.equal(reqRes.statusCode, 200, reqRes.body);
    const code = (reqRes.json().devOtp ?? reqRes.json().demoOtp) as string;
    assert.equal(db.otps.length, 1);

    // Expire the stored OTP row
    db.otps[0]!.expires_at = new Date(Date.now() - 1000);

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        phoneE164: '+9779812340000',
        code,
      },
    });
    assert.equal(verifyRes.statusCode, 410, verifyRes.body);
    assert.equal(verifyRes.json().code, 'OTP_EXPIRED');
    assert.match(verifyRes.json().error, /expired/i);
    assert.equal(db.otps.length, 0);
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});

test('House and Land categories support Crore-scale BIGINT prices and /listings/latest-meta tracks new listings', async () => {
  const uploadDir = await mkdtemp(path.join(os.tmpdir(), 'gharkhoj-house-land-'));
  const db = new InMemoryDb();
  const testEnv: AppEnv = {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: 0,
    DATABASE_URL: 'postgres://localhost/test',
    DATABASE_SSL: 'false',
    JWT_SECRET: 'test-secret-minimum-16-chars',
    CORS_ORIGINS: 'http://localhost:8081',
    WHATSAPP_ACCESS_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_OTP_TEMPLATE: 'authentication',
    UPLOAD_DIR: uploadDir,
    S3_BUCKET: '',
    S3_ENDPOINT: '',
    S3_REGION: 'auto',
    S3_ACCESS_KEY_ID: '',
    S3_SECRET_ACCESS_KEY: '',
    S3_PUBLIC_BASE_URL: '',
  };
  const { app } = await buildApp(testEnv, {
    db,
    otpRateLimiter: new SlidingWindowRateLimiter(10, 60_000),
  });

  try {
    const otpReq = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/request-otp',
      payload: { phoneE164: '+9779823456789' },
    });
    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/verify-otp',
      payload: {
        phoneE164: '+9779823456789',
        code: otpReq.json().devOtp as string,
      },
    });
    const token = verifyRes.json().token as string;

    // Initial latest-meta should be empty
    const emptyMeta = await app.inject({
      method: 'GET',
      url: '/api/v1/listings/latest-meta',
    });
    assert.equal(emptyMeta.statusCode, 200);
    assert.equal(emptyMeta.json().totalCount, 0);
    assert.equal(emptyMeta.json().latestCreatedAt, null);
    assert.equal(emptyMeta.json().newCount, 0);

    const photoHouse = await createPatternImageBase64('rings');
    const photoLand = await createPatternImageBase64('waves');

    // 2.85 Crore NPR = 28,500,000 NPR = 2,850,000,000 paisa (> 32-bit signed INT max)
    const houseRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'house',
        listingPurpose: 'sale',
        areaLabel: '4.5 Aana',
        roadAccess: '16 ft pitched',
        title: '2.5-Storey Modern House in Imadol',
        municipality: 'Lalitpur',
        toleLandmark: 'Imadol Tempo Park',
        description: 'Modern home with modular kitchen.',
        rentPaisa: 2_850_000_000,
        latitude: 27.6584,
        longitude: 85.3442,
        captureSource: 'camera',
        photoBase64: photoHouse,
        details: { amenities: ['Car Parking'] },
      },
    });
    assert.equal(houseRes.statusCode, 201, houseRes.body);
    const house = houseRes.json();
    assert.equal(house.category, 'house');
    assert.equal(house.listingPurpose, 'sale');
    assert.equal(house.areaLabel, '4.5 Aana');
    assert.equal(house.roadAccess, '16 ft pitched');
    assert.equal(house.rentPaisa, 2_850_000_000);
    assert.equal(house.priceSignal, 'fair_price');

    const baselineSince = new Date(Date.now() - 500).toISOString();

    const landRes = await app.inject({
      method: 'POST',
      url: '/api/v1/listings',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        category: 'land',
        listingPurpose: 'sale',
        areaLabel: '10 Dhur',
        roadAccess: '24 ft highway access',
        title: 'Highway-Side Investment Plot in Bharatpur',
        municipality: 'Chitwan',
        toleLandmark: 'Bharatpur Bypass Road',
        description: 'Prime highway plot.',
        rentPaisa: 1_150_000_000,
        latitude: 27.6762,
        longitude: 84.4358,
        captureSource: 'camera',
        photoBase64: photoLand,
        details: { amenities: ['Highway Frontage'] },
      },
    });
    assert.equal(landRes.statusCode, 201, landRes.body);
    const land = landRes.json();
    assert.equal(land.category, 'land');
    assert.equal(land.municipality, 'Chitwan');
    assert.equal(land.priceSignal, 'fair_price');

    const filterLand = await app.inject({
      method: 'GET',
      url: '/api/v1/listings?category=land&listingPurpose=sale',
    });
    assert.equal(filterLand.statusCode, 200);
    assert.equal(filterLand.json().items.length, 1);
    assert.equal(filterLand.json().items[0].id, land.id);

    // Move house timestamp strictly before baselineSince so latest-meta counts only the land post
    db.listings.find((l) => l.id === house.id)!.created_at = new Date(Date.now() - 60_000);
    db.listings.find((l) => l.id === land.id)!.created_at = new Date(Date.now() + 5_000);

    const metaRes = await app.inject({
      method: 'GET',
      url: `/api/v1/listings/latest-meta?since=${encodeURIComponent(baselineSince)}`,
    });
    assert.equal(metaRes.statusCode, 200, metaRes.body);
    assert.equal(metaRes.json().totalCount, 2);
    assert.equal(metaRes.json().latestId, land.id);
    assert.equal(metaRes.json().newCount, 1);
  } finally {
    await app.close();
    await rm(uploadDir, { recursive: true, force: true });
  }
});
