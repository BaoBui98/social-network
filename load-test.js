import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';

// Đọc file JSON trực tiếp (file chỉ có 1000 dòng thì RAM dư sức gánh, không cần SharedArray)
const tokens = JSON.parse(open('./tokens.json'));

export const options = {
  vus: 100,
  duration: '30s',
};

export default function () {
  // Lấy ID của User ảo hiện tại (từ 1 đến 100)
  const vuId = exec.vu.idInTest;
  
  // Gắn chặt 1 VU với 1 Token cố định
  const myToken = tokens[(vuId - 1) % tokens.length];

  const url = 'http://localhost:3000/post-likes';
  const payload = JSON.stringify({
    post_id: '23cacf50-a9ea-49e4-8593-db1e69614c1c'
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${myToken}`,
    },
  };

  const res = http.post(url, payload, params);

  // 🌟 ĐIỂM SỬA 2: Đọc JSON response để xem API trả về gì
  let isSuccessLike = false;
  let isDuplicateLike = false;

  try {
    const body = res.json();
    if (body.success === true) isSuccessLike = true;
    if (body.success === false && body.message.includes('đã like')) isDuplicateLike = true;
  } catch (e) {
    // Catch lỗi nếu response không phải là JSON (ví dụ server sập trả về 502)
  }

  // 🌟 ĐIỂM SỬA 3: Phân loại check rõ ràng để hiển thị đẹp trên Report của k6
  check(res, {
    '[HTTP] Status 201': (r) => r.status === 201,
    '[LOGIC] Like thành công (Lần đầu)': () => isSuccessLike === true,
    '[LOGIC] Bị chặn do Like trùng lặp': () => isDuplicateLike === true,
  });

  // Với 100 VU và sleep 0.1s -> Bạn đang bắn khoảng 1000 requests / 1 giây (RPS) vào server
  sleep(0.1);
}
