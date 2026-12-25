# Thử Vận May

Trang tạo bộ số ngẫu nhiên cho **Lotto 5/35**, **Mega 6/45** và **Power 6/55**. Website công khai tại https://thanhau1105.github.io/goodluck/; người dùng không cần đăng nhập, tài khoản ChatGPT hoặc khóa API.

## Sử dụng

- Chọn hình thức và tạo từ 1 đến 5 dãy. Với Lotto, 5 bóng chính màu xanh lá, số phụ màu vàng luôn nằm cuối dãy.
- Bấm số trên bảng để loại trừ; bấm lần nữa để bỏ loại trừ. Nút **Xóa hết** xóa toàn bộ số loại trừ và các kỳ đang chọn của hình thức hiện tại.
- Đánh dấu 1–3 kỳ gần nhất rồi bấm **Thêm số từ … kỳ đã chọn**. Các số được thêm vào bảng hiện tại, giữ những số đã chọn thủ công. Số trùng chỉ thêm một lần. **Bỏ chọn kỳ** chỉ bỏ dấu chọn các kỳ; muốn xóa số đã nhập, bấm số trên bảng hoặc **Xóa hết**.
- Lotto nhập riêng số chính và số phụ. Kết quả Power hiển thị 6 bóng chính màu vàng và bóng số Power màu đỏ ở cuối. Power chỉ nhập 6 số chính vào số loại trừ.
- Mặc định các dãy không lặp số chính với nhau như phiên bản trước. Có thể tắt tùy chọn này khi số còn lại ít. Số phụ Lotto được lấy từ bảng riêng, có thể bằng một số chính hoặc lặp ở dãy khác.
- Lựa chọn loại trừ được lưu trên thiết bị, riêng cho từng hình thức. Chế độ duyệt riêng tư hoặc chặn lưu trữ vẫn sử dụng được bằng bộ nhớ phiên hiện tại.

Tên “Max 3D Pro” trong phiên bản cũ không khớp với thể lệ 5 số 1–35 và 1 số phụ 1–12. Phiên bản này sửa thành **Lotto 5/35**, để kết quả và cách loại trừ khớp đúng sản phẩm Vietlott.

## Lịch quay và thời gian cập nhật

| Hình thức | Giờ Việt Nam | Ngày quay |
| --- | --- | --- |
| [Lotto 5/35](https://vietlott.vn/vi/tin-tuc/tin-hoat-dong/20235-thong-bao-chinh-thuc-phat-hanh-san-pham-xo-so-tu-chon-lotto-535/) | 13h và 21h | Hằng ngày |
| [Power 6/55](https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/655) | 18h | Thứ Ba, thứ Năm, thứ Bảy |
| [Mega 6/45](https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/645) | 18h | Thứ Tư, thứ Sáu, Chủ nhật |

Trong **Ba kỳ gần nhất**, bấm **Kiểm tra ngay** để kiểm tra lại cả bản dữ liệu trên web và nguồn lịch sử đầy đủ. Nút này luôn yêu cầu lại lịch sử cho hình thức đang xem, kể cả khi thiếu nhiều kỳ hoặc cả ngày. Giao diện đã bỏ khung lịch quay, bộ chọn tần suất và dòng thông báo kỳ mới nhất theo yêu cầu. Cơ chế kiểm tra nền vẫn được giữ nguyên, với mặc định 30 giây khi chờ kết quả và tiếp tục tôn trọng tần suất đã lưu trước đó trên thiết bị. Trang dừng kiểm tra định kỳ khi đã có kết quả hoặc khi bị ẩn. Việc tự cập nhật không thay đổi dãy vừa quay hay số đã loại trừ. Khi chưa nhận được kỳ đến hạn, trang hiển thị cảnh báo thay vì coi lần tải dữ liệu cũ là cập nhật thành công.

Giờ quay là giờ **bắt đầu**. Từ kỳ mới đầu tiên sau khi nâng cấp, hệ thống lưu thời điểm phát hiện đủ bộ số (`firstSeenAt`) trong dữ liệu. Thời điểm này có thể muộn hơn lúc nguồn đăng. Theo yêu cầu, giao diện đã bỏ dòng nguồn và thời điểm kiểm tra, cùng nhãn “Không cần đăng nhập”.

## Nguồn dữ liệu

Các trang lịch sử chính thức của Vietlott dùng để lấy ba kỳ gần nhất gồm

- [Lotto 5/35](https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/winning-number-535)
- [Mega 6/45](https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/winning-number-645)
- [Power 6/55](https://vietlott.vn/vi/trung-thuong/ket-qua-trung-thuong/winning-number-655)

Khi chờ kỳ mới, trang và trình cập nhật nền có thể lấy dữ liệu trực tiếp từ XSMN.net cho [Lotto](https://www.xsmn.net/kqxslotto535), [Mega](https://www.xsmn.net/kqxsmega) và [Power](https://www.xsmn.net/kqxspower). Chỉ ghép kỳ hoàn tất, đúng phiên, đủ số hợp lệ và nối tiếp lịch sử theo đúng mã kỳ. Luồng trực tiếp này chỉ phục vụ một phiên và có thể trống sau nửa đêm.

Để phục hồi nhiều kỳ bị thiếu, ứng dụng đọc thêm lịch sử công khai từ [vietvudanh/vietlott-data](https://github.com/vietvudanh/vietlott-data), với ba tệp [Lotto](https://raw.githubusercontent.com/vietvudanh/vietlott-data/master/data/power535.jsonl), [Mega](https://raw.githubusercontent.com/vietvudanh/vietlott-data/master/data/power645.jsonl) và [Power](https://raw.githubusercontent.com/vietvudanh/vietlott-data/master/data/power655.jsonl). Nguồn này hỗ trợ CORS nên trình duyệt có thể tải trực tiếp khi bấm kiểm tra, không cần tài khoản hay khóa API. Ứng dụng chọn ba mã kỳ mới nhất, kiểm tra số/ngày/phiên, tính liên tiếp và đối chiếu với các kỳ đã biết trước khi nhận dữ liệu. Không suy đoán bộ số bị thiếu từ một kết quả đơn lẻ. `process_time` là thời gian nhà cung cấp thu thập, không phải thời gian công bố kết quả. Trình duyệt chỉ gửi yêu cầu dữ liệu công khai cho loại đang xem, không gửi số đã chọn.

`scripts/update-results.mjs` kiểm tra ngày, mã kỳ và số trước khi lưu ba kỳ vào `data/results.json`. Lịch sử ưu tiên Vietlott, có trang chi tiết và lịch sử XSMN.net dự phòng khi Vietlott bị chặn, chưa cập nhật hoặc không truy cập được. Khi hai nguồn đó chưa có kỳ đến hạn, chương trình thử nguồn lịch sử JSONL. Khi bảng Vietlott chỉ có ngày, trình đọc phân biệt hai phiên Lotto theo thứ tự của ba kỳ liên tiếp cùng lịch chuẩn. Trang giữ bản hợp lệ nếu dữ liệu mới bị thiếu, lỗi hoặc cũ hơn. Sau khoảng chờ 15 phút cho Lotto hoặc 33 phút cho Mega/Power, kết quả vẫn cũ được đánh dấu lỗi và workflow báo thất bại sau khi lưu bản hợp lệ. HTTP 200 và bộ số đúng định dạng không được coi là bằng chứng đã có kỳ mới nhất.

## Cập nhật nền

Workflow **Refresh lottery results** được hẹn khởi động trước 4 phút. Trình cập nhật chờ đến giờ quay và kiểm tra khoảng mỗi phút đến khi có đủ kết quả, tối đa đến phút 15 cho Lotto hoặc phút 33 cho Mega và Power. Các lượt dự phòng ở phút 13, 42 của giờ quay, phút 42 của giờ tiếp theo và 6h42 sáng kiểm tra bù kỳ còn thiếu. Lượt chạy muộn tự tính lại kỳ cần lấy theo giờ Việt Nam. Khi dữ liệu đã đủ, hệ thống bỏ qua các lần lấy lại và triển khai thừa. Có thể chạy thủ công một loại hoặc tất cả tại **Actions → Refresh lottery results → Run workflow**.

Đây là GitHub Pages với dữ liệu được cập nhật bằng GitHub Actions, không cần backend thường trực. Kho công khai sử dụng hạ tầng miễn phí. Lịch Actions có thể chạy trễ; [GitHub cũng có thể vô hiệu lịch sau 60 ngày kho công khai không có hoạt động](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule). Khi đó bật lại workflow trong tab Actions. Việc thay đổi HTML của Vietlott có thể cần cập nhật bộ phân tích; dữ liệu cũ không được đánh dấu thành mới khi lỗi.

## Chạy tại máy

Yêu cầu Node.js 22 trở lên. Không có thư viện bên ngoài hoặc bước build cho website.

```sh
npm test
npm run update-results
python -m http.server 4173
```

Mở http://localhost:4173. Các module JavaScript của trang cần chạy qua HTTP.

## Triển khai

Trong **Settings → Pages → Source**, chọn **GitHub Actions**. Workflow `pages.yml` tự xuất bản khi đẩy lên nhánh `main`; chỉ các tệp công khai được đóng gói. Workflow cập nhật kết quả gọi lại workflow triển khai sau khi lưu dữ liệu để bản công khai thực sự đổi, kể cả commit được tạo bởi `GITHUB_TOKEN`.

Giao diện có safe area cho iPhone, cỡ chữ biểu mẫu 16px, hỗ trợ phóng to và giảm chuyển động. Bảng Lotto hiển thị số chính bên trái với 5 cột và số phụ bên phải với 2 cột, kể cả trên điện thoại. Các ô Lotto được thu gọn theo chiều rộng màn hình, cao 40px trên điện thoại. Thẻ ba kỳ gần nhất đặt ngày giờ cạnh mã kỳ và dàn đều các bóng số. Đã kiểm tra trên Chrome và WebKit ở 320, 375, 393, 402, 440, 768 và 1280px.

Các dãy được tạo ngẫu nhiên theo lựa chọn của người dùng. Việc loại trừ kết quả cũ không làm tăng xác suất trúng thưởng.
