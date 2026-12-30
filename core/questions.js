// BỘ CÂU HỎI – Ngày hội Học sinh, Sinh viên 9/1
// Sửa câu hỏi ngay trong file này. Mỗi câu: q (đề), o (4 đáp án A B C D), a (đáp án đúng: 0=A, 1=B, 2=C, 3=D), note (giải thích ngắn, hiện khi công bố đáp án).
// File này chỉ nằm trên máy chủ: điện thoại thí sinh không bao giờ tải được đáp án trước khi công bố.

// ===== TRÒ CHƠI 1: 20 CÂU CHÍNH =====
const G1 = [
  { q: 'Ngày Truyền thống học sinh, sinh viên Việt Nam là ngày nào?', o: ['26/3', '9/1', '15/5', '20/11'], a: 1, note: 'Ngày 9/1, gắn với cuộc đấu tranh của học sinh, sinh viên Sài Gòn – Chợ Lớn năm 1950.' },
  { q: 'Cuộc đấu tranh ngày 9/1/1950 của học sinh, sinh viên diễn ra ở đâu?', o: ['Hà Nội', 'Huế', 'Sài Gòn – Chợ Lớn', 'Đà Nẵng'], a: 2, note: 'Học sinh, sinh viên Sài Gòn – Chợ Lớn xuống đường sáng 9/1/1950.' },
  { q: 'Người học sinh anh dũng hy sinh trong cuộc đấu tranh ngày 9/1/1950 là ai?', o: ['Lý Tự Trọng', 'Trần Văn Ơn', 'Nguyễn Văn Trỗi', 'Lê Văn Tám'], a: 1, note: 'Anh Trần Văn Ơn hy sinh ngày 9/1/1950.' },
  { q: 'Anh Trần Văn Ơn là học sinh của trường nào?', o: ['Trường Gia Long', 'Trường Pétrus Ký', 'Trường Quốc học Huế', 'Trường Bưởi'], a: 1, note: 'Anh Ơn học Ban tú tài trường Pétrus Ký.' },
  { q: 'Trường Pétrus Ký năm xưa nay là trường nào ở TP.HCM?', o: ['THPT chuyên Lê Hồng Phong', 'THPT Nguyễn Thị Minh Khai', 'THPT Lê Quý Đôn', 'THPT chuyên Trần Đại Nghĩa'], a: 0, note: 'Trường Pétrus Ký nay là Trường THPT chuyên Lê Hồng Phong.' },
  { q: 'Trường nữ sinh Gia Long, một trong những trường tham gia cuộc đấu tranh 9/1/1950, nay mang tên gì?', o: ['THPT Nguyễn Thị Minh Khai', 'THPT Trưng Vương', 'THPT Lê Hồng Phong', 'THPT Marie Curie'], a: 0, note: 'Trường Gia Long nay là Trường THPT Nguyễn Thị Minh Khai (TP.HCM).' },
  { q: 'Sáng 9/1/1950 có hơn bao nhiêu học sinh, sinh viên Sài Gòn – Chợ Lớn xuống đường?', o: ['Hơn 200', 'Hơn 2.000', 'Hơn 20.000', 'Hơn 200.000'], a: 1, note: 'Hơn 2.000 học sinh, sinh viên cùng thầy cô và khoảng 7.000 người dân.' },
  { q: 'Quê hương của anh Trần Văn Ơn ở tỉnh nào (theo địa giới năm 1950)?', o: ['Tiền Giang', 'Bến Tre', 'Long An', 'Vĩnh Long'], a: 1, note: 'Xã Phước Thạnh, huyện Châu Thành, tỉnh Bến Tre (nay thuộc tỉnh Vĩnh Long).' },
  { q: 'Anh Trần Văn Ơn hy sinh khi chưa tròn bao nhiêu tuổi?', o: ['17 tuổi', '19 tuổi', '21 tuổi', '23 tuổi'], a: 1, note: 'Anh sinh ngày 14/4/1931, hy sinh ngày 9/1/1950, khi chưa tròn 19 tuổi.' },
  { q: 'Ngày 12/1/1950, có hơn bao nhiêu người đi đưa tang anh Trần Văn Ơn?', o: ['Khoảng 5.000 người', 'Hơn 5 vạn người', 'Khoảng 500 người', 'Hơn 50 vạn người'], a: 1, note: 'Hơn 5 vạn người đi đưa tang, 10 vạn người đứng hai bên đường tiễn biệt.' },
  { q: 'Đại hội nào đã quyết định lấy ngày 9/1 hằng năm làm Ngày truyền thống học sinh, sinh viên?', o: ['Đại hội Đoàn toàn quốc lần thứ II', 'Đại hội toàn quốc Liên đoàn Thanh niên Việt Nam lần thứ nhất', 'Đại hội Hội Sinh viên Việt Nam lần thứ I', 'Đại hội Đảng lần thứ II'], a: 1, note: 'Đại hội toàn quốc Liên đoàn Thanh niên Việt Nam lần thứ nhất, tháng 2/1950.' },
  { q: 'Đại hội quyết định chọn ngày 9/1 (tháng 2/1950) được tổ chức ở đâu?', o: ['Hà Nội', 'Sài Gòn', 'Việt Bắc', 'Huế'], a: 2, note: 'Đại hội diễn ra tại chiến khu Việt Bắc.' },
  { q: 'Năm 2027 là kỷ niệm bao nhiêu năm Ngày truyền thống học sinh, sinh viên Việt Nam?', o: ['75 năm', '76 năm', '77 năm', '80 năm'], a: 2, note: '9/1/1950 – 9/1/2027: tròn 77 năm.' },
  { q: 'Ngày 9/1 cũng là ngày truyền thống của tổ chức nào?', o: ['Hội Liên hiệp Thanh niên Việt Nam', 'Hội Sinh viên Việt Nam', 'Đội Thiếu niên Tiền phong Hồ Chí Minh', 'Hội Khuyến học Việt Nam'], a: 1, note: 'Đại hội V Hội Sinh viên Việt Nam (11/1993) chọn 9/1 làm ngày truyền thống của Hội.' },
  { q: 'Danh hiệu cao quý dành cho sinh viên tiêu biểu do Hội Sinh viên Việt Nam trao tặng là gì?', o: ['Sinh viên 3 tốt', 'Sinh viên 5 tốt', 'Sinh viên xuất sắc', 'Sinh viên vàng'], a: 1, note: 'Sinh viên 5 tốt: đạo đức tốt, học tập tốt, thể lực tốt, tình nguyện tốt, hội nhập tốt.' },
  { q: 'Chiến dịch tình nguyện hè của sinh viên cả nước, gắn với chiếc áo màu xanh, có tên là gì?', o: ['Mùa hè xanh', 'Xuân tình nguyện', 'Tiếp sức mùa thi', 'Kỳ nghỉ hồng'], a: 0, note: 'Chiến dịch tình nguyện Mùa hè xanh.' },
  { q: 'Chương trình tình nguyện của sinh viên dịp Tết Nguyên đán có tên là gì?', o: ['Mùa hè xanh', 'Xuân tình nguyện', 'Tiếp sức mùa thi', 'Hiến máu nhân đạo'], a: 1, note: 'Chương trình Xuân tình nguyện.' },
  { q: 'Giải thưởng của Trung ương Hội Sinh viên Việt Nam tôn vinh cán bộ Hội và sinh viên tiêu biểu, gợi nhớ tháng của ngày 9/1, có tên là gì?', o: ['Sao Tháng Giêng', 'Lý Tự Trọng', 'Sao Tháng Tám', 'Gương mặt trẻ'], a: 0, note: 'Giải thưởng Sao Tháng Giêng.' },
  { q: 'Đoàn Thanh niên Cộng sản Hồ Chí Minh được thành lập vào ngày nào?', o: ['9/1/1950', '26/3/1931', '15/5/1941', '19/5/1890'], a: 1, note: 'Ngày 26/3/1931.' },
  { q: 'Bác Hồ viết: "Non sông Việt Nam có trở nên tươi đẹp hay không… chính là nhờ một phần lớn ở công học tập của các em". Bức thư này gửi học sinh nhân dịp nào?', o: ['Ngày khai trường đầu tiên của nước Việt Nam Dân chủ Cộng hòa (9/1945)', 'Tết Trung thu năm 1950', 'Ngày thành lập Đoàn 26/3', 'Ngày 9/1/1950'], a: 0, note: 'Thư gửi học sinh nhân ngày khai trường đầu tiên, tháng 9/1945.' },
];

// ===== TRÒ CHƠI 1: 3 CÂU DỰ PHÒNG (khi bằng điểm) =====
// Câu hỏi dự phòng Trạm 1 (khó hơn): dùng khi bằng điểm ở ranh giới top 4. Chỉ các bạn bằng điểm trả lời, đúng +10, sai 0, không dùng ngôi sao.
const G1_TB = [
  { q: 'Trong đám tang anh Trần Văn Ơn ngày 12/1/1950, ngoài hơn 5 vạn người đi đưa tang, có khoảng bao nhiêu người đứng hai bên đường tiễn đưa?', o: ['1 vạn người', '3 vạn người', '10 vạn người', '50 vạn người'], a: 2, note: 'Khoảng 10 vạn người đứng hai bên đường.' },
  { q: 'Cùng hơn 2.000 học sinh, sinh viên xuống đường ngày 9/1/1950 còn có khoảng bao nhiêu người dân Sài Gòn – Chợ Lớn?', o: ['Khoảng 700 người', 'Khoảng 2.000 người', 'Khoảng 7.000 người', 'Khoảng 70.000 người'], a: 2, note: 'Khoảng 7.000 người dân cùng tham gia.' },
  { q: 'Trong cuộc đấu tranh ngày 9/1/1950, ngoài anh Trần Văn Ơn hy sinh, có hơn bao nhiêu học sinh, sinh viên bị thương nặng?', o: ['Hơn 10', 'Hơn 30', 'Hơn 100', 'Hơn 300'], a: 1, note: 'Hơn 30 học sinh, sinh viên bị thương nặng.' },
  { q: 'Anh Trần Văn Ơn quê ở xã nào của huyện Châu Thành, tỉnh Bến Tre?', o: ['Xã Phước Thạnh', 'Xã Tân Thạch', 'Xã An Hóa', 'Xã Giao Long'], a: 0, note: 'Xã Phước Thạnh, huyện Châu Thành, tỉnh Bến Tre (nay thuộc tỉnh Vĩnh Long).' },
  { q: 'Tượng đài Anh hùng liệt sĩ Trần Văn Ơn ở TP.HCM được đặt tại công viên nào?', o: ['Công viên Tao Đàn', 'Công viên Bách Tùng Diệp', 'Công viên Lê Văn Tám', 'Công viên 23/9'], a: 1, note: 'Công viên Bách Tùng Diệp.' },
  { q: 'Lực lượng Thanh niên xung phong Việt Nam ra đời vào năm nào?', o: ['1945', '1950', '1954', '1965'], a: 1, note: 'Ngày 15/7/1950.' },
  { q: 'Nhạc sĩ nào sáng tác bài "Lên đàng", bài ca gắn liền với phong trào học sinh, sinh viên?', o: ['Văn Cao', 'Lưu Hữu Phước', 'Hoàng Vân', 'Phạm Tuyên'], a: 1, note: 'Nhạc sĩ Lưu Hữu Phước.' },
  { q: 'Phong trào "Ba sẵn sàng" của thanh niên miền Bắc ra đời vào năm nào?', o: ['1954', '1964', '1975', '1986'], a: 1, note: 'Năm 1964, thời kỳ kháng chiến chống Mỹ.' },
  { q: 'Nữ anh hùng nào hy sinh tại Côn Đảo năm 1952 khi tuổi đời còn rất trẻ?', o: ['Nguyễn Thị Minh Khai', 'Võ Thị Sáu', 'Nguyễn Thị Định', 'Mạc Thị Bưởi'], a: 1, note: 'Anh hùng Võ Thị Sáu.' },
  { q: 'Tiêu chí nào KHÔNG thuộc danh hiệu "Sinh viên 5 tốt"?', o: ['Đạo đức tốt', 'Thể lực tốt', 'Hội nhập tốt', 'Lao động tốt'], a: 3, note: '5 tiêu chí: Đạo đức tốt, Học tập tốt, Thể lực tốt, Tình nguyện tốt, Hội nhập tốt.' },
];

// ===== TRÒ CHƠI 2: RUNG CHUÔNG VÀNG – 9 Ô (ô 1 → ô 9) + 3 câu dự phòng =====
// Trạm 2: câu hỏi được lấy LẦN LƯỢT theo thứ tự (mỗi lượt chọn mảnh ghép 1 câu), sau đó dùng tiếp G2_TB.
const G2 = [
  { q: 'Bài thơ "Không có việc gì khó, chỉ sợ lòng không bền…" Bác Hồ tặng lực lượng nào năm 1951?', o: ['Thanh niên xung phong', 'Thiếu niên Tiền phong', 'Dân quân du kích', 'Sinh viên Hà Nội'], a: 0, note: 'Bác tặng đơn vị Thanh niên xung phong năm 1951.' },
  { q: 'Đội Thiếu niên Tiền phong Hồ Chí Minh được thành lập vào ngày nào?', o: ['15/5/1941', '26/3/1931', '9/1/1950', '1/6/1945'], a: 0, note: 'Ngày 15/5/1941.' },
  { q: 'Ngày Quốc tế Sinh viên là ngày nào?', o: ['9/1', '26/3', '17/11', '20/11'], a: 2, note: 'Ngày 17/11.' },
  { q: 'Người đội trưởng đầu tiên của Đội Thiếu niên Tiền phong Hồ Chí Minh là ai?', o: ['Lê Văn Tám', 'Kim Đồng', 'Võ Thị Sáu', 'Lý Tự Trọng'], a: 1, note: 'Anh Kim Đồng (Nông Văn Dền).' },
  { q: 'Ngày truyền thống của Hội Liên hiệp Thanh niên Việt Nam là ngày nào?', o: ['15/10', '26/3', '9/1', '15/5'], a: 0, note: 'Ngày 15/10/1956.' },
  { q: 'Câu nói bất hủ "Hãy nhớ lấy lời tôi!" là của anh hùng nào?', o: ['Nguyễn Văn Trỗi', 'Trần Văn Ơn', 'Lý Tự Trọng', 'Phan Đình Giót'], a: 0, note: 'Anh hùng Nguyễn Văn Trỗi, hy sinh ngày 15/10/1964.' },
  { q: 'Tháng nào hằng năm được gọi là "Tháng Thanh niên"?', o: ['Tháng 1', 'Tháng 3', 'Tháng 5', 'Tháng 7'], a: 1, note: 'Tháng 3, gắn với ngày thành lập Đoàn 26/3.' },
  { q: '"Con đường của thanh niên chỉ có thể là con đường cách mạng" là câu nói của ai?', o: ['Kim Đồng', 'Lý Tự Trọng', 'Trần Văn Ơn', 'Nguyễn Văn Trỗi'], a: 1, note: 'Anh Lý Tự Trọng, hy sinh năm 1931 khi chưa tròn 18 tuổi.' },
  { q: 'Chiến dịch tình nguyện "Mùa hè xanh" được Thành Đoàn TP.HCM khởi xướng lần đầu vào năm nào?', o: ['1975', '1986', '1994', '2005'], a: 2, note: 'Năm 1994.' },
  { q: 'Học sinh, sinh viên biểu tình ngày 9/1/1950 đòi điều gì?', o: ['Bảo đảm an ninh cho học sinh, thả học sinh, sinh viên bị bắt', 'Tăng học bổng', 'Xây thêm trường học', 'Giảm học phí'], a: 0, note: 'Đòi bảo đảm an ninh cho học sinh, sinh viên và trả tự do cho những người bị bắt.' },
  { q: 'Anh hùng Nguyễn Văn Trỗi hy sinh vào năm nào?', o: ['1954', '1964', '1968', '1972'], a: 1, note: 'Ngày 15/10/1964.' },
  { q: 'Anh Trần Văn Ơn được truy tặng danh hiệu nào?', o: ['Anh hùng Lực lượng vũ trang nhân dân', 'Anh hùng Lao động', 'Nhà giáo Nhân dân', 'Chiến sĩ thi đua toàn quốc'], a: 0, note: 'Anh hùng Lực lượng vũ trang nhân dân.' },
  { q: 'Hội Sinh viên Việt Nam chọn ngày 9/1 làm ngày truyền thống của Hội tại Đại hội lần thứ mấy (năm 1993)?', o: ['Lần thứ III', 'Lần thứ IV', 'Lần thứ V', 'Lần thứ VI'], a: 2, note: 'Đại hội đại biểu toàn quốc Hội Sinh viên Việt Nam lần thứ V (11/1993).' },
  { q: 'Phong trào thi đua nào là của thanh niên miền Bắc thời kỳ chống Mỹ cứu nước?', o: ['Ba sẵn sàng', 'Ba đảm đang', 'Mùa hè xanh', 'Kế hoạch nhỏ'], a: 0, note: 'Phong trào "Ba sẵn sàng".' },
  { q: 'Anh hùng Lý Tự Trọng quê gốc ở tỉnh nào?', o: ['Nghệ An', 'Hà Tĩnh', 'Quảng Bình', 'Thanh Hóa'], a: 1, note: 'Quê gốc ở Hà Tĩnh; anh sinh ra và lớn lên ở Thái Lan rồi về nước hoạt động.' },
  { q: 'Chương trình nào của Đoàn – Hội hỗ trợ thí sinh mỗi kỳ thi tốt nghiệp THPT?', o: ['Tiếp sức mùa thi', 'Xuân tình nguyện', 'Kỳ nghỉ hồng', 'Ngày Chủ nhật xanh'], a: 0, note: 'Chương trình Tiếp sức mùa thi.' },
  { q: 'Tên thật của anh Kim Đồng là gì?', o: ['Nông Văn Dền', 'Hoàng Văn Thụ', 'Nông Văn Thàn', 'Lý Văn Dền'], a: 0, note: 'Anh Kim Đồng tên thật là Nông Văn Dền, người dân tộc Nùng, quê Cao Bằng.' },
  { q: 'Nhân dịp 9/1, cùng với "Sinh viên 5 tốt", danh hiệu nào dành cho học sinh được tuyên dương cấp Trung ương?', o: ['Học sinh 3 tốt', 'Học sinh 5 tốt', 'Học sinh 4 rèn luyện', 'Học sinh thanh lịch'], a: 0, note: '"Học sinh 3 tốt" và "Học sinh 3 rèn luyện".' },
];
const G2_TB = [
  { q: 'Anh Trần Văn Ơn sinh năm nào?', o: ['1929', '1931', '1933', '1935'], a: 1, note: 'Anh sinh ngày 14/4/1931.' },
  { q: 'Đám tang anh Trần Văn Ơn diễn ra vào ngày nào?', o: ['9/1/1950', '10/1/1950', '12/1/1950', '19/1/1950'], a: 2, note: 'Ngày 12/1/1950.' },
  { q: 'Thông điệp gửi học sinh, sinh viên dịp kỷ niệm 76 năm Ngày truyền thống (2026) là "Tâm trong – Trí sáng – …". Vế còn lại là gì?', o: ['Hoài bão lớn', 'Sức khỏe tốt', 'Tình nguyện tốt', 'Hội nhập tốt'], a: 0, note: '"Tâm trong – Trí sáng – Hoài bão lớn".' },
];

// ===== HÌNH ẢNH Ô CHỮ (trò chơi 2) =====
// file: ảnh đặt trong public/img/g2 (tên file ngẫu nhiên để thí sinh khó đoán) ; answer: đáp án để kỹ thuật đối chiếu.
const IMAGES = [
  { id: 'tvon', file: '/img/g2/d2641a445ff1.jpg', answer: 'Anh hùng liệt sĩ Trần Văn Ơn' },
  { id: 'bieutinh', file: '/img/g2/f98ea6f344a0.jpg', answer: 'Cuộc biểu tình của học sinh, sinh viên ngày 9/1/1950' },
];

module.exports = { G1, G1_TB, G2, G2_TB, IMAGES };
