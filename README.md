# Mô phỏng nước bắn

Web app mô phỏng nước bắn khi đi tè vào bồn cầu: tia nước vỡ thành giọt, giọt văng ra vành, sàn, quần và tường. Chạy thẳng trong trình duyệt, không cần cài gì.

**Chơi ngay: https://masterchem-cooker.github.io/pee-simulator/**

![Mặt cắt bồn cầu với tia nước và giọt văng](screenshot.png)

## Chạy trên máy

Tải về rồi mở `index.html` bằng trình duyệt. Không có bước build, không có thư viện ngoài (chỉ phông chữ lấy từ Google Fonts).

## Dùng

- Kéo trong hình để nhắm, kéo vòi để đổi chỗ đứng.
- Chọn một trong 8 kiểu bấm sẵn, hoặc chỉnh góc tia, lưu lượng, bàng quang, rung tay, mực nước.
- Quay chậm tới 1/16, cận cảnh, xả nước, bật tiếng.
- Bản đồ giọt bắn nhìn từ trên và bảng so sánh xem kiểu nào ít phải lau nhất.

## Mã nguồn

| Tệp | Nội dung |
|---|---|
| `index.html` | Khung trang và kiểu dáng |
| `engine.js` | Vật lý, không đụng DOM, chạy được cả trong Node |
| `view.js` | Hình vẽ, điều khiển, biểu đồ |

## Độ tin cậy

Dựa trên thí nghiệm:

- Góc chạm khoảng 30° giảm chừng 95% lượng bắn, giọt có đường kính trung vị 4,4–7,2 mm: *Splash-free urinals for global sustainability and accessibility*, PNAS Nexus 2025, [doi:10.1093/pnasnexus/pgaf087](https://doi.org/10.1093/pnasnexus/pgaf087) (tra qua PubMed).
- Tia vỡ thành giọt sau khoảng 15 cm: Splash Lab, qua [Popular Science](https://www.popsci.com/article/science/science-addresses-problem-pee-splashback/).

Ước lượng: tỉ lệ bắn khi chạm vuông góc, tác dụng của lớp giấy, hình dáng bồn. Hãy tin thứ tự giữa các kiểu hơn là số mL tuyệt đối.

## Giấy phép

[MIT](LICENSE): được dùng, sửa và chia sẻ lại, miễn là giữ dòng ghi tên tác giả.
