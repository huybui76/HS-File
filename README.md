# HS File

Trình quản lý, chuyển đổi và phát media cho Resolume và trình chiếu. Mã nguồn macOS nằm trong macOS/ và mã nguồn Windows nằm trong Windows/.

- **macOS 0.5.32** có Capture, Preview/Program, PDF → PowerPoint, chuyển đổi DXV3 và xử lý tài liệu.
- **Windows 0.5.25** cập nhật cách dùng lại khung hình đã chỉnh màu và giảm tần số cập nhật hình xem Program. Nhánh Windows có bộ tính năng riêng.

## Build

macOS cần Apple Silicon, Xcode Command Line Tools, Rust và Homebrew FFmpeg. Từ thư mục macOS, chạy bash tests/package.sh với đường dẫn tuyệt đối đến một thư mục staging mới. Xem README trong thư mục macOS để biết công cụ cho các luồng chuyển đổi và kiểm thử.

Để đóng gói Windows, chuẩn bị Electron win32-x64 trong Windows/dist, đổi tên electron.exe thành HS File.exe, đặt ffmpeg.exe và ffprobe.exe trong Windows/app/bin, rồi dùng NSIS để chạy Windows/setup.nsi. Windows/package.sh mô tả quy trình dùng NSIS trên máy Mac. Bộ cài tải từ mục Releases.
