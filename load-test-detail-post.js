import http from 'k6/http';
import { check } from 'k6';
import { Trend, Counter } from 'k6/metrics';

// Định nghĩa các biến thống kê tuỳ chỉnh để tách riêng V1 và V2
const v2Duration = new Trend('v2_duration');
const v1Duration = new Trend('v1_duration');
const v2Reqs = new Counter('v2_requests');
const v1Reqs = new Counter('v1_requests');

export const options = {
  insecureSkipTLSVerify: true,
  noConnectionReuse: false,
  scenarios: {
    v2_direct_db: {
      executor: 'constant-vus',
      vus: 1000,
      duration: '5s',
      startTime: '0s',
      exec: 'testV2'
    },
    v1_cache_lock: {
      executor: 'constant-vus',
      vus: 1000,
      duration: '5s',
      startTime: '10s',
      exec: 'testV1'
    }
  }
};

const postId = '23cacf50-a9ea-49e4-8593-db1e69614c1c';
const BASE_URL = 'http://localhost:3000/public/posts';

export function testV2() {
  const res = http.get(`${BASE_URL}/v2/${postId}`);
  
  // Ghi nhận số liệu cho V2
  v2Duration.add(res.timings.duration);
  v2Reqs.add(1);
  
  check(res, {
    '[V2] status is 200 (Success)': (r) => r.status === 200,
    '[V2] status is 404 (Not Found)': (r) => r.status === 404,
  });
}

export function testV1() {
  const res = http.get(`${BASE_URL}/${postId}`);
  
  // Ghi nhận số liệu cho V1
  v1Duration.add(res.timings.duration);
  v1Reqs.add(1);
  
  check(res, {
    '[V1] status is 200 (Success)': (r) => r.status === 200,
    '[V1] status is 404 (Not Found)': (r) => r.status === 404,
    '[V1] status is 503 (Lock Timeout)': (r) => r.status === 503,
  });
}
