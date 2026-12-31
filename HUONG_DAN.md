# Trò chơi Ngày hội Học sinh – Sinh viên 9/1

Trường TH – THCS – THPT Ngô Thời Nhiệm
Giáo viên hướng dẫn: Võ Thành Tân
Thiết kế – vận hành: Vũ Nguyễn Tùng Lâm (11A4)

## Các trang

| Trang | Ai dùng | Ghi chú |
|---|---|---|
| `/` | Thí sinh (quét QR) | Nhập họ tên và lớp. **7 thí sinh, mỗi khối 6, 7, 8, 9, 10, 11, 12 một bạn** (khối đã có người thì hệ thống chặn). |
| `/bang.html` | Máy chiếu | Chỉ hiển thị, không có nút điều khiển. Nhập mật khẩu BTC, phím F để toàn màn hình. |
| `/dieu-khien.html` | Kỹ thuật | Bảng điều khiển: mọi thao tác bấm ở đây (laptop thứ hai, máy tính bảng hoặc điện thoại). Phím Space bấm nút chính. |
| `/khan-gia.html` | Khán giả (quét QR trên màn chiếu) | Trò chơi Ai nhanh tay cho khán giả, khoảng 200 người. |
| `/in-qr.html` | In phiếu QR | 8 phiếu trên 1 trang A4 (ghi khối 6 → 12 và 1 phiếu dự phòng), hoặc 1 phiếu lớn. Màn chiếu không hiện QR. |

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

**Trạm 1 – Tiếp lửa 9/1**
- 20 câu, mỗi câu 15 giây. Hết giờ màn chiếu hiện "HẾT GIỜ" và đứng chờ.
- Kỹ thuật bấm **Đưa ra kết quả**: ai đúng có dấu ✓ xanh, ai sai có dấu ✕ đỏ trên biểu tượng.
- Đúng +10; sai hoặc không chọn: không bị trừ điểm.
- Ngôi sao hy vọng (mỗi bạn 1 lần trong 20 câu chính; câu dự phòng không dùng ngôi sao): đúng +20, sai hoặc không chọn −10. Đầu mỗi câu có **8 giây chọn ngôi sao**: màn chiếu và điện thoại **chưa hiện câu hỏi lẫn đáp án** (điện thoại cũng chưa nhận nội dung câu hỏi); ai bật ngôi sao thì tên hiện ngay trên màn chiếu. Hết 8 giây câu hỏi và đáp án mới hiện và bắt đầu đếm 15 giây. Kỹ thuật có thể bấm **⏩ Hiện đáp án ngay** để bỏ qua. Sau khi câu hỏi đã hiện thì không bật ngôi sao được nữa. Khi **tất cả thí sinh đã dùng ngôi sao**, các câu sau tự bỏ qua 8 giây này, vào thẳng câu hỏi.
- Không tự sang câu: kỹ thuật bấm **Câu tiếp theo**.
- Bảng xếp hạng bật/tắt bất cứ lúc nào bằng nút **📊 Bảng xếp hạng** trên thanh trên cùng (hoặc phím **B**). Khi đang hỏi: bảng thu gọn hiện bên phải màn chiếu (Trạm 2: thẻ thí sinh có số thứ hạng). Khi đã công bố đáp án, chưa sang câu tiếp: khoảng 3,5 giây sau bảng hiện toàn màn hình, xếp lại thứ tự có hoạt ảnh, điểm cộng/trừ và mũi tên lên/xuống hạng. Bảng giữ trạng thái bật qua các câu cho đến khi tắt.
- Mỗi khối có một biểu tượng: 6 🐣, 7 🐰, 8 🦊, 9 🐼, 10 🐬, 11 🦁, 12 🦅 (sửa trong `public/js/common.js`). Biểu tượng sáng lên khi thí sinh đã chọn đáp án.
- Sau câu 20 lấy 4 bạn điểm cao nhất. **Bằng điểm ở ranh giới top 4** (ví dụ hạng 4 và hạng 5 cùng điểm): màn chiếu báo tên các bạn bằng điểm và số suất còn lại; bảng điều khiển tự tick sẵn các bạn đó, kỹ thuật bấm **⚔ Chạy câu dự phòng** (hoặc Space). Có **10 câu dự phòng khó hơn**. Chỉ các bạn bằng điểm trả lời, đúng được **+10 điểm phụ (DP)**, sai 0, không dùng ngôi sao. Điểm phụ chỉ dùng để xếp hạng giữa các bạn đang bằng điểm, không vượt qua bạn khác. Công bố xong, màn chiếu báo "Đã xác định đủ 4 gương mặt" hoặc "Vẫn bằng điểm – câu tiếp theo". Hết 10 câu vẫn bằng thì chọn tay danh sách rồi bấm Chốt.
- **Ảnh đại diện:** vào phòng xong, điện thoại mở camera trước, nhắc "Cười lên nào!", đếm 3 giây rồi chụp (cho chụp lại, chọn ảnh có sẵn hoặc bỏ qua để dùng linh vật). Ảnh hiện ở sảnh chờ, ra mắt, dải thí sinh, bảng xếp hạng, Trạm 2 và màn vinh danh. Ảnh được xóa khi bấm "Xóa hết thí sinh" hoặc mời thí sinh ra.

**Trạm 2 – Đi tìm hình ảnh bí mật**
- 4 bạn điểm cao nhất Trạm 1, chơi theo thứ tự khối thấp đến cao, điểm Trạm 2 tính từ 0.
- Hình bí mật chia **15 mảnh ghép** (5 × 3). Thí sinh Trạm 2 thấy hình và các mảnh đã mở ngay trên điện thoại. Mỗi bạn có **2 lượt** chọn mảnh ghép (4 bạn = 8 lượt). Đến lượt ai, bạn đó nói số mảnh ghép (1–15), kỹ thuật bấm số đó. Câu hỏi lấy lần lượt từ bộ 21 câu. Các bạn chưa bị loại cùng trả lời trên điện thoại (15 giây).
- Kỹ thuật bấm **Đưa ra kết quả**: mảnh ghép được chọn **luôn được mở** dù trả lời đúng hay sai. Người được chọn đúng **+20**; các bạn còn lại đúng **+10**; sai không trừ điểm.
- **Phần đoán hình:** chơi xong 8 lượt, kỹ thuật bấm **🔔 HIỆN CHUÔNG**. Màn chiếu đếm "Chuẩn bị 3–2–1" rồi đếm 1 → 5 giây; chuông hiện cùng lúc trên điện thoại các bạn còn quyền. Ai bấm nhanh nhất giành quyền đoán (nói to hoặc gõ đáp án trên điện thoại). Kỹ thuật bấm **Đúng** (bạn đó **+30**, dừng, màn chiếu hiện "Xin chúc mừng bạn … đã đoán được hình ảnh bí mật", rồi vinh danh kèm bảng xếp hạng Trạm 2) hoặc **Sai** (bạn đó **bị loại**; kỹ thuật bấm hiện chuông lần nữa cho các bạn còn lại). Hết 5 giây không ai bấm thì hiện chuông lại hoặc kết thúc.
- Không ai đoán được: kỹ thuật bấm "Kết thúc Trạm 2 – tổng kết theo điểm".
- **Nhà vô địch** là bạn có điểm Trạm 2 cao nhất trong các bạn chưa bị loại. Bằng điểm: ưu tiên bạn đoán đúng hình, rồi điểm Trạm 1. Kỹ thuật có thể kết thúc sớm bằng nút "Kết thúc Trạm 2 – tổng kết theo điểm".
- Hình hiển thị trọn khung, nền mờ phía sau. Hình mặc định: chân dung anh hùng Trần Văn Ơn; có sẵn hình cuộc biểu tình 9/1/1950, hoặc tải ảnh khác trên bảng điều khiển.

## Khán giả: Ai nhanh tay (5 lượt)

1. Trên bảng điều khiển chọn tab **⚡ Khán giả – Ai nhanh tay**. Dán bộ 5 câu hỏi theo mẫu (Câu 1: …, A. … B. … C. … D. …, Đáp án: X) rồi bấm **Lưu bộ câu hỏi**. Chỉnh thời gian mỗi câu (mặc định 20 giây).
2. Bấm **📲 Mở trò chơi khán giả**: màn chiếu chuyển sang giao diện Ai nhanh tay (nền cam – hồng – tím) với mã QR lớn (trang `/khan-gia.html`), số người tham gia tăng dần và tên người vừa vào.
3. Khán giả nhập **họ tên thật có dấu** và lớp (giáo viên ghi GV). Hệ thống chặn biệt danh: họ phải là họ Việt có dấu, mỗi chữ phải là chữ tiếng Việt, không số, không ký hiệu; mỗi họ tên + lớp chỉ đăng ký 1 lần.
4. **Bắt đầu lượt 1** → câu hỏi hiện trên màn chiếu và điện thoại, đếm ngược, đếm số người đã trả lời.
5. **Đưa ra kết quả** → hiện đáp án đúng, phần trăm chọn từng đáp án; khoảng 4 giây sau màn chiếu hiện **người đúng nhanh nhất** (tên, lớp, số giây), dòng "MỜI BAN TỔ CHỨC TRAO QUÀ!", pháo giấy, và 4 người nhanh tiếp theo. Điện thoại người thắng hiện "BẠN ĐÚNG NHANH NHẤT! Mời lên sân khấu nhận quà".
6. **Lượt tiếp theo** cho lượt 2 → 5, cuối cùng **Tổng kết** hiện danh sách 5 người nhận quà. Mặc định mỗi lượt tính riêng: ai đúng nhanh nhất lượt đó thì thắng, kể cả người đã thắng lượt trước. Muốn mỗi người chỉ nhận quà 1 lần thì bấm nút cài đặt để đổi.
7. Khán giả chỉ quét mã và nhập tên **một lần**, chơi được cả 5 lượt. Nút **🔄 Chơi lại từ lượt 1 (giữ người chơi)** xóa kết quả, giữ nguyên danh sách người đã vào. Nút **🗑 Xóa danh sách khán giả** xóa hẳn, mọi người phải quét lại.
8. **Về chương trình chính** để quay lại Trạm 1 – 2. Nút **Làm lại lượt này** dùng khi có sự cố.

Tốc độ tính theo thời điểm máy chủ nhận đáp án (từ lúc câu hỏi bắt đầu).

**Sức chứa 200 người:** điện thoại khán giả đọc chung một trạng thái được bộ đệm CDN của Vercel giữ 1 giây, nên dù 200 máy cùng mở, máy chủ chỉ phải đọc Redis khoảng 1 lần mỗi giây. Ghi vào Redis chỉ xảy ra khi vào chơi (khoảng 200 × 3 lệnh) và khi chọn đáp án (200 × 3 lệnh mỗi lượt). Một lần chơi đủ 5 lượt dùng khoảng 10.000 lệnh Upstash. Đã thử 200 người chơi giả lập trên máy: vào chơi hết trong 0,2 giây, 5 lượt đều nhận đủ 200 đáp án, chọn đúng người nhanh nhất, không trùng người nhận quà.

**Hạn mức Upstash miễn phí:** 500.000 lệnh/tháng. Cả chương trình (Trạm 1, Trạm 2, khán giả, 3 trang ban tổ chức cùng mở) dùng khoảng 100.000 – 150.000 lệnh cho 45 phút. Nếu tập dượt nhiều lần trong tháng, nên thêm thẻ để chuyển sang Pay as you go (0,2 USD cho 100.000 lệnh) để không bị ngắt giữa chương trình.

## Tạo không khí cho khán giả

- **Ra mắt thí sinh:** ở sảnh chờ bấm **🎤 Ra mắt thí sinh**. Màn chiếu gọi từng bạn (tên, lớp, tiếng trống, vỗ tay), mỗi bạn khoảng 3 giây, cuối cùng hiện cả 6 bạn và chữ "SẴN SÀNG!". Sau đó bấm **▶ Bắt đầu trò chơi 1**.
- **Sau mỗi câu:** hiện số bạn chọn A, B, C, D và người trả lời đúng nhanh nhất (⚡ và số giây). Bảng điểm có chuỗi đúng từ 3 câu (🔥) và tự xếp lại theo thứ hạng.
- **Nhạc nền** (thư mục `public/audio`): nhạc vui ở sảnh chờ và bảng kết quả, nhạc hồi hộp 15 giây mỗi câu, nhạc căng thẳng khi có người rung chuông và lúc chọn ô, nhạc chiến thắng khi kết thúc. Nút **🎵 Nhạc** trên bảng điều khiển để tắt/bật nhạc ở màn chiếu.
- **Khán giả đoán hình** (Trạm 2): bấm **👥 Mời khán giả đoán hình** khi các thí sinh bế tắc hoặc đã dừng chân hết. Màn chiếu hiện dòng mời khán giả giơ tay. Khán giả đoán đúng thì bấm **✔ Khán giả đoán đúng – mở hình**, màn chiếu mở toàn bộ ảnh và hiện "KHÁN GIẢ ĐOÁN ĐÚNG!". Nhớ chuẩn bị quà cho khán giả.

## Sửa câu hỏi

Mở `core/questions.js`, sửa theo mẫu `{ q: 'đề', o: ['A','B','C','D'], a: 1, note: 'giải thích' }` (a: 0 = A, 1 = B, 2 = C, 3 = D). Lưu, `git push` là Vercel tự cập nhật.

## Trước giờ thi

- Chạy thử đủ một ván với 6 điện thoại thật (Android và iPhone).
- Bấm **Xóa hết** trên bảng điều khiển để làm sạch trước khi vào chương trình chính thức.
- Bật âm thanh máy chiếu: tiếng tích tắc 5 giây cuối, chuông, nhạc chiến thắng đều tạo bằng trình duyệt.
