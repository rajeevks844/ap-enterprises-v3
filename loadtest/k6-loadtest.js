import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:8080';

// Stages emulate normal load -> high load -> sudden traffic spike -> cooldown
export const options = {
  stages: [
    { duration: '1m', target: 50 },   // Normal ramp
    { duration: '2m', target: 250 },  // High sustained load
    { duration: '30s', target: 800 }, // Sudden spike test (validates Redis Cluster + HPA)
    { duration: '1m', target: 800 },  // Hold spike
    { duration: '1m', target: 0 }     // Scale-down cooldown
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],              // < 1% errors
    http_req_duration: ['p(50)<80', 'p(95)<250', 'p(99)<600'] // Tune targets after baseline
  }
};

export default function () {
  const r = Math.random();
  let res;
  if (r < 0.45) {
    res = http.get(`${BASE}/api/site`);
    check(res, { 'site 200': (x) => x.status === 200 });
  } else if (r < 0.75) {
    res = http.get(`${BASE}/api/rma/track/RMA-2024-0001`);
    check(res, { 'track 200': (x) => x.status === 200 });
  } else if (r < 0.92) {
    res = http.get(`${BASE}/`);
    check(res, { 'home 200': (x) => x.status === 200 });
  } else {
    res = http.get(`${BASE}/api/health/ready`);
    check(res, { 'ready 200': (x) => x.status === 200 });
  }
  sleep(0.2);
}
