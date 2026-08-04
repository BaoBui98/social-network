import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';

// Đọc file JSON trực tiếp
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

    // User ID của người sẽ được follow
    const TARGET_USER_ID = '9a907422-4af2-43eb-a2e6-f6ab4cba7b88';
    const url = `http://localhost:3000/follows/${TARGET_USER_ID}`;

    // Body trống vì ID người nhận đã nằm ở URL param
    const payload = "{}";

    const params = {
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${myToken}`,
        },
    };

    const res = http.post(url, payload, params);

    // Đọc JSON response để xem API trả về gì
    let isSuccessFollow = false;
    let isDuplicateFollow = false;

    try {
        const body = res.json();
        if (body.success === true) isSuccessFollow = true;
        if (body.success === false && body.message.includes('đã follow')) isDuplicateFollow = true;
    } catch (e) {
        // Catch lỗi nếu response không phải là JSON (ví dụ server lỗi 500/502)
    }

    // Phân loại check rõ ràng để hiển thị đẹp trên Report của k6
    check(res, {
        '[HTTP] Status 201 (Created)': (r) => r.status === 201,
        '[LOGIC] Follow thành công (Lần đầu)': () => isSuccessFollow === true,
        '[LOGIC] Bị chặn do Follow trùng lặp': () => isDuplicateFollow === true,
    });

    // Nghỉ 0.1s để điều tiết request (RPS ~ 1000 nếu vus=100)
    sleep(0.1);
}
