# BoneAI — Pediatric Wrist Fracture Detection System

Hệ thống phân tích ảnh X-quang cổ tay trẻ em hỗ trợ phát hiện vùng nghi ngờ gãy xương bằng **Multi-Model AI Inference** (YOLOv8m, YOLOv8s, Faster R-CNN ResNet50-FPN). Dự án được xây dựng theo kiến trúc tách biệt 3 tầng: **Frontend Web UI (React + TypeScript)**, **Backend Web API (ASP.NET Core 8 — Onion Architecture)** và **Python AI Inference Service (FastAPI + PyTorch/Ultralytics)**.

> **Lưu ý y tế:** BoneAI là hệ thống hỗ trợ nghiên cứu, đánh giá mô hình và tham khảo hình ảnh X-quang; kết quả từ AI không thay thế chẩn đoán lâm sàng của bác sĩ chuyên khoa.

---

## Mục lục

- [1. Tính năng chính](#1-tính-năng-chính)
- [2. Kiến trúc hệ thống](#2-kiến-trúc-hệ-thống)
- [3. Các mô hình AI tích hợp](#3-các-mô-hình-ai-tích-hợp)
- [4. Công nghệ sử dụng](#4-công-nghệ-sử-dụng)
- [5. Cấu trúc thư mục](#5-cấu-trúc-thư-mục)
- [6. Hướng dẫn cài đặt & khởi chạy](#6-hướng-dẫn-cài-đặt--khởi-chạy)
- [7. Cấu hình hệ thống](#7-cấu-hình-hệ-thống)
- [8. Danh sách API chính](#8-danh-sách-api-chính)
- [9. Kiểm thử (Testing)](#9-kiểm-thử-testing)

---

## 1. Tính năng chính

### Giao diện người dùng (Frontend Web UI)
- **Dashboard (`/dashboard`)**: Hiển thị KPI tổng quan, xu hướng phân tích theo ngày (`7d`, `30d`, `90d`, `all`), hiệu năng từng mô hình (độ trễ trung bình, độ tin cậy, tỷ lệ dương tính) và biểu đồ phân bố độ tin cậy.
- **Phân tích ảnh X-quang (`/analyze`)**: Tải lên ảnh X-quang (`.png`, `.jpg`, `.jpeg`) và chạy suy luận theo 3 chế độ: `SingleModel`, `MultiModel`, `CompareAll`.
- **Chi tiết kết quả (`/results/:analysisId`)**:
  - Trình xem ảnh X-quang tương tác hỗ trợ zoom/pan đồng bộ, điều chỉnh ngưỡng độ tin cậy (confidence threshold), chuyển đổi chế độ hiển thị từng mô hình (`Single`) hoặc vùng đồng thuận (`Consensus`).
  - Bảng chi tiết các vùng phát hiện (Bounding Box, nhãn, độ tin cậy) và bảng so sánh trực tiếp giữa các mô hình.
  - Xuất báo cáo PDF lâm sàng (`jsPDF`).
- **So sánh & Đối chiếu Ground Truth (`/compare`)**: Chạy đối chiếu đa mô hình cùng nhãn chuẩn (hỗ trợ các định dạng **YOLOv5 `.txt`**, **Pascal VOC `.xml`**, **Supervisely `.json`** — tương thích bộ dữ liệu GRAZPEDWRI-DX), tính toán IoU, Precision, Recall, F1.
- **Batch Benchmark (`/benchmark`)**: Đánh giá hàng loạt trên tập ảnh X-quang và thư mục nhãn chuẩn, vẽ biểu đồ so sánh hiệu năng giữa các mô hình và xuất dữ liệu kết quả.
- **Lịch sử phân tích (`/history`)**: Phân trang cấp độ cơ sở dữ liệu, lọc theo trạng thái và mô hình, sắp xếp, xem lại chi tiết hoặc xóa mềm (Soft Delete).

### Backend Web API (ASP.NET Core 8)
- **Quản lý ảnh an toàn**: Xác thực Magic Bytes chống giả mạo định dạng, giới hạn kích thước file (mặc định 10MB) và bảo toàn toàn vẹn dữ liệu tham chiếu (`409 Conflict` khi ảnh đang gắn với bản ghi phân tích).
- **Xử lý bất đồng bộ bền vững**: Hàng đợi tác vụ lưu trên cơ sở dữ liệu (Durable Database-backed Queue) kết hợp Background Worker, hỗ trợ `Idempotency-Key`, xử lý song song bằng `SemaphoreSlim` và tự động retry theo chiến lược exponential backoff.
- **Quản lý mô hình & Đồng bộ tự động**: Tự động seed và đồng bộ danh mục mô hình giữa Backend và Python AI Service (`/api/models/sync`).
- **Render ảnh kết quả**: Vẽ Bounding Box và nhãn trực tiếp bằng `SixLabors.ImageSharp` cho từng lần chạy độc lập.

### Python AI Service (FastAPI)
- Kiến trúc **Model Registry** + **Adapter Pattern** (`BaseInferenceAdapter`) đọc cấu hình động từ `manifest.yaml` của từng mô hình.
- Hỗ trợ chạy suy luận thực tế trên Ultralytics YOLOv8 (`.pt`) và Torchvision Faster R-CNN (`.pth`), kèm giới hạn đồng thời bảo vệ tài nguyên CPU/GPU.

---

## 2. Kiến trúc hệ thống

```mermaid
flowchart LR
    UI["Frontend Web UI\nReact + Vite (Port 3000)"] -->|/api proxy| API["Backend Web API\nASP.NET Core 8 (Port 5203)"]
    API --> DB[("SQLite (WAL) /\nSQL Server")]
    API --> FS["Local Storage\n(X-ray & Result Images)"]
    API -->|Durable Queue| Worker["Background Inference Worker"]
    Worker -->|POST /api/v1/inference| AI["Python AI Service\nFastAPI (Port 8000)"]
    AI --> Reg["Model Registry\n(YOLOv8m, YOLOv8s, Faster R-CNN)"]
```

Backend áp dụng **Onion Architecture** với luồng phụ thuộc hướng vào lõi:
`BoneAI.API` → `BoneAI.Infrastructure` → `BoneAI.Application` → `BoneAI.Domain`

---

## 3. Các mô hình AI tích hợp

| Model Key | Tên mô hình | Framework | Input Size | File trọng số | Ghi chú |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `yolov8m` | YOLOv8m Baseline Pediatric Wrist Fracture Detector | Ultralytics | `640 × 640` | `weights/yolov8m.pt` | Cân bằng độ chính xác & tốc độ (mAP50: `0.937`, Precision: `0.916`, Recall: `0.866`) |
| `yolov8s` | YOLOv8s Lightweight Wrist Fracture Detector | Ultralytics | `640 × 640` | `weights/yolov8s.pt` | Mô hình nhẹ, tối ưu tốc độ suy luận |
| `faster-rcnn` | Faster R-CNN ResNet50-FPN Fracture Detector | Torchvision | `800 × 800` | `weights/fastr-cnn.pth` | Kiến trúc Two-stage ResNet50-FPN |

> Các mô hình và siêu tham số (threshold, IoU, class mapping) được khai báo trong `AIService/models/<model-dir>/manifest.yaml`.

---

## 4. Công nghệ sử dụng

| Tầng | Công nghệ chính |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS 3, React Router 7, Axios, Recharts, Lucide Icons, jsPDF |
| **Backend** | .NET 8 (ASP.NET Core Web API), Entity Framework Core 8 (SQLite / SQL Server), SixLabors.ImageSharp, Swashbuckle (Swagger/OpenAPI) |
| **AI Service** | Python 3.10+, FastAPI, Uvicorn, Pydantic v2, Ultralytics (YOLOv8), PyTorch, Torchvision, OpenCV, Pillow, ONNX Runtime |
| **Kiểm thử** | xUnit (.NET Test Suite), Pytest + HTTPX (Python AI Service), Oxlint + TypeScript (Frontend) |

---

## 5. Cấu trúc thư mục

```text
BoneAI/
├── AIService/                  # Python FastAPI AI Inference Service
│   ├── app/
│   │   ├── api/                # Endpoints: health, models, inference
│   │   ├── core/               # Cấu hình và xử lý lỗi
│   │   ├── inference/          # BaseInferenceAdapter & YOLO/Faster R-CNN adapters
│   │   ├── registry/           # Model Registry đọc từ manifest.yaml
│   │   └── schemas/            # Pydantic request/response schemas
│   ├── models/                 # Thư mục chứa manifest.yaml và weights (.pt, .pth)
│   ├── tests/                  # Unit & integration tests (pytest)
│   └── requirements.txt
├── BoneAI.Domain/              # Entities, Enums, Domain Exceptions, Status Calculators
├── BoneAI.Application/         # Use Cases, DTOs, Service Interfaces, Business Logic
├── BoneAI.Infrastructure/      # EF Core DbContext, Repositories, Background Worker, ImageSharp
├── BoneAI.API/                 # Controllers, Global Exception Middleware, Swagger, appsettings.json
├── BoneAI.Tests/               # Unit, Integration, Scenario & Performance Tests (.NET)
├── frontend/                   # React + TypeScript + Vite Web Application
│   ├── src/
│   │   ├── api/                # Axios clients giao tiếp với Backend
│   │   ├── components/         # UI components, XRayImageViewer, bảng kết quả & modal
│   │   ├── pages/              # Dashboard, Analyze, Result, Compare, BatchBenchmark, History
│   │   ├── types/              # TypeScript interfaces/DTOs
│   │   └── utils/              # Tính toán IoU/Consensus/Metrics & tạo báo cáo PDF
│   └── package.json
├── BoneAI.sln                  # .NET Solution file
└── run.bat                     # Script khởi chạy nhanh toàn bộ 3 dịch vụ trên Windows
```

---

## 6. Hướng dẫn cài đặt & khởi chạy

### 6.1. Yêu cầu môi trường
- **.NET SDK**: 8.0 trở lên
- **Python**: 3.10 hoặc 3.11 (khuyến nghị cài đặt PyTorch hỗ trợ CUDA nếu có GPU NVIDIA)
- **Node.js**: 18.x trở lên (khuyến nghị 20 LTS) và `npm`
- **Cơ sở dữ liệu**: Mặc định sử dụng **SQLite** (tự động tạo file `BoneAI.API/Storage/BoneAI.db` kèm chế độ WAL khi chạy Development, không cần cài đặt thêm). Hỗ trợ chuyển sang **SQL Server** qua `ConnectionStrings`.

### 6.2. Cài đặt phụ thuộc (chạy lần đầu)

1. **Cài đặt Python AI Service:**
   ```bash
   cd AIService
   python -m venv venv
   venv\Scripts\activate
   pip install -r requirements.txt
   cd ..
   ```

2. **Khôi phục gói .NET Backend:**
   ```bash
   dotnet restore BoneAI.sln
   ```

3. **Cài đặt gói Frontend:**
   ```bash
   cd frontend
   npm install
   cd ..
   ```

### 6.3. Cách 1: Khởi chạy nhanh toàn bộ hệ thống (Windows)

Chạy trực tiếp file `run.bat` tại thư mục gốc của dự án:

```cmd
run.bat
```

Script sẽ tự động mở 3 cửa sổ dòng lệnh tương ứng cho AI Service (port `8000`), Backend Web API (port `5203`) và Frontend Vite (port `3000`).

### 6.4. Cách 2: Khởi chạy thủ công từng dịch vụ

Mở 3 terminal riêng biệt tại thư mục gốc `BoneAI/`:

1. **Terminal 1 — Python AI Service (Port `8000`):**
   ```bash
   python -m uvicorn app.main:app --app-dir AIService --host 0.0.0.0 --port 8000
   ```
2. **Terminal 2 — Backend Web API (Port `5203`):**
   ```bash
   dotnet run --project BoneAI.API --launch-profile http
   ```
3. **Terminal 3 — Frontend Web UI (Port `3000`):**
   ```bash
   cd frontend
   npm run dev
   ```

### 6.5. Đường dẫn truy cập sau khi khởi chạy

| Dịch vụ | Địa chỉ mặc định |
| :--- | :--- |
| **Frontend Web UI** | `http://localhost:3000` |
| **Backend Swagger UI** | `http://localhost:5203/swagger` |
| **Backend Health Check** | `http://localhost:5203/api/health` |
| **Python AI Service Docs** | `http://localhost:8000/docs` |
| **Python AI Health Check** | `http://localhost:8000/health` |

---

## 7. Cấu hình hệ thống

Các thiết lập chính của Backend nằm trong `BoneAI.API/appsettings.json`:

| Nhóm cấu hình | Khóa | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- |
| `ConnectionStrings` | `DefaultConnection` | `Data Source=Storage/BoneAI.db` | Chuỗi kết nối SQLite (hoặc SQL Server) |
| `ImageStorage` | `RootPath` | `Storage/Images` | Thư mục lưu trữ ảnh X-quang gốc và ảnh kết quả |
| `ImageStorage` | `MaxFileSizeInBytes` | `10485760` (10 MB) | Giới hạn dung lượng tối đa mỗi ảnh tải lên |
| `AIService` | `BaseUrl` | `http://localhost:8000` | Địa chỉ kết nối đến Python AI Service |
| `AIService` | `TimeoutSeconds` | `120` | Thời gian chờ tối đa cho mỗi yêu cầu suy luận |
| `AIService` | `MaxDegreeOfParallelism` | `3` | Số tác vụ suy luận song song tối đa |
| `AIService` | `EnableMockFallback` | `false` | Bật/tắt chế độ fallback giả lập khi AI Service lỗi |
| `DatasetLabels` | `RootPath` | `""` | Đường dẫn mặc định tới thư mục chứa nhãn Ground Truth cục bộ |

---

## 8. Danh sách API chính

### Backend Web API (`http://localhost:5203`)

| Nhóm | Endpoint | Mô tả |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Kiểm tra trạng thái Backend API |
| **Images** | `POST /api/images/upload`, `GET /api/images`, `GET /api/images/{id}`, `GET /api/images/{id}/file`, `DELETE /api/images/{id}` | Quản lý tải lên, xem metadata, stream file và xóa ảnh X-quang |
| **Models** | `GET /api/models`, `GET /api/models/{id}`, `GET /api/models/{id}/status`, `POST /api/models/sync`, `PATCH /api/models/{id}/status` | Quản lý danh mục mô hình AI và đồng bộ với AI Service |
| **Analysis** | `POST /api/analysis`, `GET /api/analysis/{id}`, `GET /api/analysis/models`, `GET /api/analysis/ai-service-health` | Khởi tạo, theo dõi tiến trình phân tích và kiểm tra kết nối AI Service |
| **Results** | `GET /api/results/{analysisId}`, `GET /api/results/runs/{runId}`, `GET /api/results/{analysisId}/comparison`, `GET /api/results/runs/{runId}/image` | Lấy kết quả suy luận, bảng so sánh mô hình và ảnh đã vẽ Bounding Box |
| **History** | `GET /api/history`, `GET /api/history/{id}`, `DELETE /api/history/{id}` | Truy vấn lịch sử phân trang/lọc và xóa mềm bản ghi phân tích |
| **Analytics** | `GET /api/analytics/overview?range=7d` | Thống kê KPI, xu hướng theo ngày, hiệu năng mô hình cho Dashboard |
| **Labels** | `GET /api/labels/config`, `GET /api/labels/search`, `GET /api/labels/content` | Đọc và tìm kiếm tệp nhãn Ground Truth (`yolov5`, `pascalvoc`, `supervisely`) |

### Python AI Service (`http://localhost:8000`)

| Endpoint | Mô tả |
| :--- | :--- |
| `GET /health` | Kiểm tra tình trạng dịch vụ và trạng thái sẵn sàng của các mô hình |
| `GET /models` | Liệt kê danh mục mô hình đã đăng ký từ `manifest.yaml` |
| `POST /api/v1/inference` | Thực thi suy luận phát hiện gãy xương trên ảnh X-quang đầu vào |

---

## 9. Kiểm thử (Testing)

### .NET Backend Tests
```bash
dotnet test
```

### Python AI Service Tests
```bash
pytest AIService
```

### Frontend Lint & Type-check Build
```bash
cd frontend
npm run lint
npm run build
```
