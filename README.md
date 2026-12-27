# 🐺 HUYẾT NGUYỆT — Web Game Ma Sói 3D Trực Tuyến

Web game Ma Sói trực tuyến lấy cảm hứng từ **Agrou (Steam)** với đấu trường lửa trại 3D (Three.js), hỗ trợ mượt mà **4 đến 16 người chơi cùng lúc**, hệ thống **12 vai trò Tarot minh họa độc bản**, **EXP / Lên cấp / Vàng**, và **Cửa hàng Skin nhân vật & Thú cưng 3D**.

---

## Tính Năng Nổi Bật
- **Đấu Trường Lửa Trại 3D (Three.js / React Three Fiber)**: 16 chỗ ngồi quanh đống lửa bập bùng, 3 bản đồ 3D (*Làng Sương Mù*, *Rừng Huyền Bí*, *Hang Đá Cổ*), ánh sáng chuyển đổi Ngày / Bình Minh / Đêm Trăng Máu, click trực tiếp nhân vật 3D để hành động và bỏ phiếu.
- **12 Vai Trò (3 Phe) Chuẩn Agrou**:
  - *Phe Dân Làng*: Dân Làng, Tiên Tri, Phù Thủy, Bảo Vệ, Thợ Săn, Thần Tình Yêu, Quạ Đen, Nhà Ngoại Cảm.
  - *Phe Ma Sói*: Ma Sói, Sói Hắc Ám (Chuyển hóa).
  - *Phe Độc Lập*: Sát Thủ Bóng Đêm, Thiên Thần Lạc Lối.
- **Quản Lý Phòng Linh Hoạt**: Tạo phòng công khai / riêng tư có mật khẩu, mã mời 6 ký tự, tùy biến bộ bài vai trò & thời gian, đá người chơi, chuyển Chủ Phòng, và **Bot AI thông minh** lấp đầy 16 chỗ để chơi thử ngay.
- **EXP, Vàng, Skin & Thú Cưng 3D**:
  - 8 bộ Skin nhân vật 3D & 6 Thú cưng 3D đồng hành xoay thử 360° trực tiếp trong Cửa Hàng.
  - Tự động tính EXP, Lên Cấp, thưởng Vàng sau mỗi ván, điểm danh hàng ngày +100 Vàng, Bảng Xếp Hạng & Lịch Sử Đấu.
- **Database Dual-Engine (Zero-Config Local + Cloud PostgreSQL)**:
  - Mặc định chạy **SQLite (WAL mode)** tự khởi tạo bảng và lưu dữ liệu tại `data/werewolf.db`.
  - Chuyển sang **PostgreSQL** (Supabase / Neon / Render / Railway) ngay lập tức chỉ bằng cách đặt biến môi trường `DATABASE_URL`.

---

## Chạy Local (Phát Triển & Production)

```bash
# 1. Cài đặt thư viện
npm install

# 2. Khởi tạo / cập nhật Database
npm run db:migrate

# 3. Chạy chế độ phát triển (Server :3001 + Client :5173)
npm run dev

# Hoặc build bản Production (phục vụ cả web + socket trên 1 cổng :3001)
npm run build
npm start
```

### Kiểm Thử Tải 16 Người Chơi Đồng Thời
Khi server đang chạy tại cổng `3001`:
```bash
npm run test:16players
```

---

## Triển Khai Lên Cloud (1-Chạm)

Dự án đã tích hợp sẵn toàn bộ cấu hình triển khai và tự động khởi tạo database:
- **Render.com (Web + PostgreSQL miễn phí)**: Đẩy mã nguồn lên GitHub -> vào Render chọn **New Blueprint Instance** -> Render tự đọc file `render.yaml`, dựng Docker container và gắn sẵn PostgreSQL.
- **Railway**: Kết nối repo GitHub + thêm PostgreSQL plugin -> Railway tự đọc `railway.json` & `Dockerfile`.
- **Fly.io (Singapore region - ping thấp từ VN)**:
  ```bash
  fly launch --copy-config
  fly volumes create werewolf_data --region sin --size 1
  fly deploy
  ```
- **Docker Compose (VPS tự host kèm PostgreSQL 16)**:
  ```bash
  docker compose up -d --build
  ```
