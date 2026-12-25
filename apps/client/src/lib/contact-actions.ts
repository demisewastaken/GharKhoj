import { Linking, Platform, Share } from 'react-native';

import { formatListingPrice } from '@/lib/money';

export interface ShareableListingSummary {
  id: string;
  title: string;
  price: number;
  purpose?: 'rent' | 'sale';
  city?: string;
}

export interface InquiryListingSummary {
  title: string;
  price: number;
  purpose?: 'rent' | 'sale';
  city?: string;
}

/**
 * Converts integer paisa to whole NPR rupees for share/WhatsApp inquiry text without floats.
 */
export function paisaToWholeNpr(rentPaisa: number): number {
  return Number(BigInt(Math.trunc(rentPaisa)) / 100n);
}

/**
 * Opens the device phone dialer for a verified Nepali owner number.
 */
export async function callOwnerPhone(phoneE164: string): Promise<void> {
  const normalized = phoneE164.trim();
  if (!normalized) {
    throw new Error('Owner phone number is unavailable.');
  }

  try {
    await Linking.openURL(`tel:${normalized}`);
  } catch {
    throw new Error('No phone dialer is available on this device.');
  }
}

/**
 * Opens WhatsApp with a prefilled inquiry message about the selected listing.
 */
export async function openWhatsAppInquiry(
  phoneE164: string,
  listing: InquiryListingSummary,
): Promise<void> {
  const digits = phoneE164.replace(/\D/g, '');
  if (!digits) {
    throw new Error('Owner WhatsApp number is unavailable.');
  }

  const priceText = formatListingPrice(BigInt(listing.price) * 100n, listing.purpose ?? 'rent');
  const message = `Namaste! I found your listing '${listing.title}' (${priceText}) on GharKhoj. Is it still available?`;
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;

  try {
    await Linking.openURL(url);
  } catch {
    throw new Error('Unable to open WhatsApp on this device.');
  }
}

/**
 * Shares a direct GharKhoj listing link natively on Android/iOS or via Web Share / clipboard.
 */
export async function shareListing(
  listing: ShareableListingSummary,
): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = `https://gharkhoj-client.vercel.app/listing/${encodeURIComponent(listing.id)}`;
  const priceText = formatListingPrice(BigInt(listing.price) * 100n, listing.purpose ?? 'rent');
  const shareText = `${listing.title} — ${priceText}${listing.city ? ` in ${listing.city}` : ''} on GharKhoj`;

  if (Platform.OS !== 'web') {
    const result = await Share.share({
      title: listing.title,
      message: `${shareText}\n${url}`,
      url,
    });
    return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
  }

  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: listing.title,
          text: shareText,
          url,
        });
        return 'shared';
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return 'cancelled';
        }
        // Fall back to copying the URL below when Web Share is rejected or blocked.
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return 'copied';
    }
  }

  throw new Error('Sharing is unavailable on this device.');
}
