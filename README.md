# Thử Vận May

Trang tạo bộ số ngẫu nhiên cho **Lotto 5/35**, **Mega 6/45** và **Power 6/55**. Website công khai tại https://thanhau1105.github.io/goodluck/; người dùng không cần đăng nhập, tài khoản ChatGPT hoặc khóa API.

## Sử dụng

- Chọn hình thức và tạo từ 1 đến 5 dãy. Với Lotto, số phụ màu vàng luôn nằm cuối dãy.
- Bấm số trên bảng để loại trừ; bấm lần nữa để bỏ loại trừ. Nút **Xóa hết** xóa toàn bộ số loại trừ và các kỳ đang chọn của hình thức hiện tại.
- Đánh dấu 1–3 kỳ gần nhất rồi bấm **Thêm số từ … kỳ đã chọn**. Các số được thêm vào bảng hiện tại, giữ những số đã chọn thủ công. Số trùng chỉ thêm một lần. **Bỏ chọn kỳ** chỉ bỏ dấu chọn các kỳ; muốn xóa số đã nhập, bấm số trên bảng hoặc **Xóa hết**.
- Lotto nhập riêng số chính và số phụ. Power chỉ nhập 6 số chính; bóng vàng trong lịch sử là số Power, không phải một số người chơi chọn thêm.
- Mặc định các dãy không lặp số chính với nhau như phiên bản trước. Có thể tắt tùy chọn này khi số còn lại ít. Số phụ Lotto được lấy từ bảng riêng, có thể bằng một số chính hoặc lặp ở dãy khác.
- Lựa chọn loại trừ được lưu trên thiết bị, riêng cho từng hình thức. Chế độ duyệt riêng tư hoặc chặn lưu trữ vẫn sử dụng được bằng bộ nhớ phiên hiện tại.

Tên “Max 3D Pro” trong phiên bản cũ không khớp với thể lệ 5 số 1–35 và 1 số phụ 1–12. Phiên bản này sửa thành **Lotto 5/35**, để kết quả và cách loại trừ khớp đúng sản phẩm Vietlott.

## Dữ liệu chính thức và cập nhật

Nguồn ưu tiên là lịch sử chính thức của Vietlott:

- [Lotto 5/35](https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/winning-number-535)
- [Mega 6/45](https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/winning-number-645)
- [Power 6/55](https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/winning-number-655)

Vietlott có thể chặn địa chỉ IP của GitHub Actions. Khi đó chương trình dùng nguồn dự phòng XSMN.net: [Lotto](https://www.xsmn.net/kqxslotto535), [Mega](https://www.xsmn.net/kqxsmega), [Power](https://www.xsmn.net/kqxspower). Nguồn thực tế được ghi rõ cho từng hình thức trên giao diện; không gắn nhãn nguồn dự phòng thành dữ liệu lấy trực tiếp từ Vietlott.

`scripts/update-results.mjs` lấy ba kỳ hoàn tất gần nhất cho từng hình thức, kiểm tra ngày/kỳ/số và lưu vào `data/results.json`. Nếu trang lịch sử không dùng được, chương trình thử trang chi tiết chính thức và liên kết kỳ trước, rồi đến nguồn dự phòng. Nếu các nguồn đều lỗi hoặc dữ liệu không hợp lệ, chương trình giữ nguyên bộ số và thời điểm kiểm tra thành công trước đó; giao diện hiện cảnh báo. Thời điểm trong giao diện dùng giờ Việt Nam. Giao diện ghi ngày và mã kỳ, không tự suy đoán giờ phiên quay.

Workflow **Refresh lottery results** chạy hằng ngày theo giờ Việt Nam: 13:10, 13:35, 18:45, 21:10 và 21:35. Có thể chạy ngay trong tab **Actions → Refresh lottery results → Run workflow** của GitHub. Nút tải lại trên website lấy bản JSON đã được máy chủ cập nhật; nó không trực tiếp kích hoạt thu thập từ Vietlott.

Đây là GitHub Pages với dữ liệu được cập nhật bằng GitHub Actions, không cần backend thường trực. Kho công khai sử dụng hạ tầng miễn phí. Lịch Actions có thể chạy trễ; [GitHub cũng có thể vô hiệu lịch sau 60 ngày kho công khai không có hoạt động](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Khi đó bật lại workflow trong tab Actions. Việc thay đổi HTML của Vietlott có thể cần cập nhật bộ phân tích; dữ liệu cũ không được đánh dấu thành mới khi lỗi.

## Chạy tại máy

Yêu cầu Node.js 22 trở lên. Không có thư viện bên ngoài hoặc bước build cho website.

```sh
npm test
npm run update-results
python -m http.server 4173
```

Mở http://localhost:4173. Website dùng module JavaScript nên nên chạy qua HTTP, không mở trực tiếp `index.html` bằng `file://`.

## Triển khai

Trong **Settings → Pages → Source**, chọn **GitHub Actions**. Workflow `pages.yml` tự xuất bản khi đẩy lên nhánh `main`; chỉ các tệp công khai được đóng gói. Workflow cập nhật kết quả gọi lại workflow triển khai sau khi lưu dữ liệu để bản công khai thực sự đổi, kể cả commit được tạo bởi `GITHUB_TOKEN`.

Giao diện có safe area cho iPhone, nút số tối thiểu 44px, cỡ chữ biểu mẫu 16px, hỗ trợ phóng to và giảm chuyển động. Đã kiểm tra tự động các kích thước mobile 320–440px và desktop; trình duyệt trên thiết bị thật có thể có khác biệt nhỏ.

Các dãy được tạo ngẫu nhiên theo lựa chọn của người dùng. Việc loại trừ kết quả cũ không làm tăng xác suất trúng thưởng.
