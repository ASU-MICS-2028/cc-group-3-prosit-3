import http from 'k6/http';
import { check, sleep } from 'k6';

// Lab 10 Part C (#6): ramp load test (0 -> 20 -> 100 -> 0 VUs) against the SmartCity API.
// Usage: BASE_URL=http://<alb-dns-name> k6 run loadtest/ramp.js
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:8000').replace(/\/$/, '');

export const options = {
  stages: [
    { duration: '30s', target: 20 },   // warm-up ramp to 20 VUs
    { duration: '1m', target: 100 },   // ramp up to 100 VUs
    { duration: '2m30s', target: 100 }, // hold 100 VUs long enough for CloudWatch 3-min scale-out window
    { duration: '30s', target: 0 },    // ramp down to 0 VUs
  ],
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<2000'],
  },
};

const ENDPOINTS = [
  '/readings/latest',
  '/readings/latest?domain=flood',
  '/readings/latest?neighbourhood=nima',
  '/alerts',
  '/open-data/air_quality',
  '/settings/season',
];

export default function () {
  const path = ENDPOINTS[Math.floor(Math.random() * ENDPOINTS.length)];
  const res = http.get(`${BASE_URL}${path}`, { timeout: '10s' });
  check(res, {
    'status is 200': (r) => r.status === 200,
    'body is json': (r) => r.body && (r.body.startsWith('[') || r.body.startsWith('{')),
  });
  sleep(0.25);
}
