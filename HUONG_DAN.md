# Trò chơi Ngày hội Học sinh – Sinh viên 9/1

Trường TH – THCS – THPT Ngô Thời Nhiệm
Giáo viên hướng dẫn: Võ Thành Tân
Thiết kế – vận hành: Vũ Nguyễn Tùng Lâm (11A4)

## Các trang

| Trang | Ai dùng | Ghi chú |
|---|---|---|
| `/` | Thí sinh (quét QR) | Nhập họ tên và lớp (khối 6 đến 12). Tối đa 6 bạn. |
| `/bang.html` | Máy chiếu | Chỉ hiển thị, không có nút điều khiển. Nhập mật khẩu BTC, phím F để toàn màn hình. |
| `/dieu-khien.html` | Kỹ thuật | Bảng điều khiển: mọi thao tác bấm ở đây (laptop thứ hai, máy tính bảng hoặc điện thoại). Phím Space bấm nút chính. |
| `/in-qr.html` | In phiếu QR | 6 phiếu đánh số trên 1 trang A4, hoặc 1 phiếu lớn. Màn chiếu không hiện QR. |

Mật khẩu ban tổ chức mặc định: `091950`. Nên đổi bằng biến môi trường `HSSV_KEY` trên Vercel.

## Đưa lên Vercel (làm một lần)

1. Đẩy thư mục này lên một repo GitHub mới, để chế độ **Private** (đáp án nằm trong `core/questions.js`).
   ```
   git init
   git add .
   git commit -m "Tro choi ngay hoi HSSV 9/1"
   git branch -M main
   git remote add origin https://github.com/<tai-khoan>/<ten-repo>.git
   git push -u origin main
   ```
2. Vào vercel.com → **Add New… → Project** → chọn repo vừa đẩy → Framework Preset: **Other** → **Deploy**. Không cần lệnh build.
3. Tạo cơ sở dữ liệu: trong project, mở tab **Storage** → **Create Database** → chọn **Upstash for Redis** → vùng **Singapore** → **Connect** vào project. Vercel tự thêm `KV_REST_API_URL` và `KV_REST_API_TOKEN`.
   - Hoặc dùng lại Upstash đang có: vào **Settings → Environment Variables**, thêm `KV_REST_API_URL` và `KV_REST_API_TOKEN` (lấy ở trang Upstash, mục REST API). Trò chơi dùng khóa có tiền tố `hssv9:` nên không đụng dữ liệu khác.
4. **Settings → Environment Variables**: thêm `HSSV_KEY` = mật khẩu ban tổ chức.
5. Tab **Deployments** → bấm **Redeploy** để nhận biến mới.
6. Mở `https://<ten-project>.vercel.app/bang.html` trên laptop nối máy chiếu. Phiếu QR in từ `/in-qr.html` (nút 🖨 In mã QR trong bảng điều khiển) tự lấy địa chỉ này.

Hàm máy chủ đặt ở vùng Singapore (`vercel.json`, `regions: sin1`) cho nhanh từ Việt Nam. Upstash cũng nên chọn Singapore.

## Chạy dự phòng trên laptop (không cần Internet)

Khi mạng 4G hoặc Vercel có sự cố: laptop và điện thoại thí sinh vào **cùng một Wi-Fi** (có thể phát Wi-Fi từ điện thoại), rồi chạy:
```
node server.js
```
Màn hình in ra địa chỉ dạng `http://192.168.x.x:8080/`. Mở `http://localhost:8080/bang.html` trên laptop; QR sẽ lấy địa chỉ này nếu mở bằng IP (`http://192.168.x.x:8080/bang.html`). Cần cài Node.js 18 trở lên.

## Luật đã cài

**Trò chơi 1 – Tiếp lửa 9/1**
- 20 câu, mỗi câu 15 giây. Hết giờ màn chiếu hiện "HẾT GIỜ" và đứng chờ.
- Kỹ thuật bấm **Đưa ra kết quả**: ai đúng có dấu ✓ xanh, ai sai có dấu ✕ đỏ trên biểu tượng.
- Đúng +10; sai hoặc không chọn: không bị trừ điểm.
- Ngôi sao hy vọng (mỗi bạn 1 lần cho cả 20 câu và 3 câu dự phòng): đúng +20, sai hoặc không chọn −10. Màn chiếu hiện "Học sinh … lớp … đã dùng ngôi sao hy vọng cho câu hỏi này".
- Không tự sang câu: kỹ thuật bấm **Câu tiếp theo**.
- Bảng điểm chỉ hiện khi kỹ thuật bấm **📊 Hiện bảng điểm lên màn chiếu** (bấm lại để ẩn).
- Mỗi khối có một biểu tượng: 6 🐣, 7 🐰, 8 🦊, 9 🐼, 10 🐬, 11 🦁, 12 🦅 (sửa trong `public/js/common.js`). Biểu tượng sáng lên khi thí sinh đã chọn đáp án.
- Sau câu 20 lấy 4 bạn điểm cao nhất. Bằng điểm ở ranh giới: tick lớp được làm câu dự phòng (tối đa 3 câu), hoặc chốt danh sách thủ công.

**Trò chơi 2 – Rung chuông vàng**
- 4 bạn chơi theo thứ tự khối thấp đến cao.
- Đến lượt ai, thí sinh nói số ô, kỹ thuật bấm ô đó trên bảng điều khiển; câu hỏi hiện trên màn chiếu và điện thoại người đó (15 giây). Kỹ thuật bấm **Đưa ra kết quả** để chấm.
- Đúng: mở ô. Sai hoặc hết giờ: dừng chân, ô giữ nguyên (chọn lại ô đó sẽ dùng câu dự phòng).
- Mọi thí sinh còn thi đều có nút **Rung chuông vàng** bất cứ lúc nào: nhập đáp án hình → hiện lên màn chiếu, đồng hồ tạm dừng. Kỹ thuật bấm **Đúng** (mở toàn bộ hình, chiến thắng) hoặc **Sai** (thí sinh đó dừng chân).
- Hình hiển thị trọn khung (không bị cắt), nền mờ phía sau. Hình mặc định: chân dung anh hùng Trần Văn Ơn. Có sẵn hình cuộc biểu tình 9/1/1950, hoặc tải ảnh khác ngay trên bảng điều khiển.

## Tạo không khí cho khán giả

- **Ra mắt thí sinh:** ở sảnh chờ bấm **🎤 Ra mắt thí sinh**. Màn chiếu gọi từng bạn (tên, lớp, tiếng trống, vỗ tay), mỗi bạn khoảng 3 giây, cuối cùng hiện cả 6 bạn và chữ "SẴN SÀNG!". Sau đó bấm **▶ Bắt đầu trò chơi 1**.
- **Sau mỗi câu:** hiện số bạn chọn A, B, C, D và người trả lời đúng nhanh nhất (⚡ và số giây). Bảng điểm có chuỗi đúng từ 3 câu (🔥) và tự xếp lại theo thứ hạng.
- **Nhạc nền** (thư mục `public/audio`): nhạc vui ở sảnh chờ và bảng kết quả, nhạc hồi hộp 15 giây mỗi câu, nhạc căng thẳng khi có người rung chuông và lúc chọn ô, nhạc chiến thắng khi kết thúc. Nút **🎵 Nhạc** trên bảng điều khiển để tắt/bật nhạc ở màn chiếu.
- **Khán giả đoán hình** (trò chơi 2): bấm **👥 Mời khán giả đoán hình** khi các thí sinh bế tắc hoặc đã dừng chân hết. Màn chiếu hiện dòng mời khán giả giơ tay. Khán giả đoán đúng thì bấm **✔ Khán giả đoán đúng – mở hình**, màn chiếu mở toàn bộ ảnh và hiện "KHÁN GIẢ ĐOÁN ĐÚNG!". Nhớ chuẩn bị quà cho khán giả.

## Sửa câu hỏi

Mở `core/questions.js`, sửa theo mẫu `{ q: 'đề', o: ['A','B','C','D'], a: 1, note: 'giải thích' }` (a: 0 = A, 1 = B, 2 = C, 3 = D). Lưu, `git push` là Vercel tự cập nhật.

## Trước giờ thi

- Chạy thử đủ một ván với 6 điện thoại thật (Android và iPhone).
- Bấm **Xóa hết** trên bảng điều khiển để làm sạch trước khi vào chương trình chính thức.
- Bật âm thanh máy chiếu: tiếng tích tắc 5 giây cuối, chuông, nhạc chiến thắng đều tạo bằng trình duyệt.
