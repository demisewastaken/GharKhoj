import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 200,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:3001';

export default function () {
  const res = http.get(
    `${BASE_URL}/api/v1/listings?campus=pulchowk&maxWalkMinutes=20&category=room_flat`,
  );

  check(res, {
    'status is 200': (r) => r.status === 200,
    'returns items array': (r) => {
      try {
        const body = r.json();
        return Array.isArray(body.items);
      } catch {
        return false;
      }
    },
  });

  sleep(0.5);
}
