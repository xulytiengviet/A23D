# CVNSS4.0 Image → Three.js Studio

Công cụ tĩnh chạy trên GitHub Pages để chuyển một ảnh đối tượng thành:

- `Canonical Object IR` dạng JSON;
- `componentTree` và `geometryAst`;
- `ambiguityRegistry` cho phần hình học không quan sát được;
- tên hàm, biến, node ID và nhãn runtime theo CVNSS4.0;
- mã Three.js ES module;
- prompt + JSON có thể đưa vào ChatGPT/Codex để tiếp tục tinh chỉnh mô hình 3D.

## Kiến trúc

```text
Ảnh đối tượng
  ↓
Image Evidence Analyzer
  ├─ foreground mask
  ├─ bounding box
  ├─ silhouette points
  ├─ dominant colors
  ├─ edge density
  └─ symmetry / confidence
  ↓
Canonical Object IR JSON
  ├─ preSpecAssessment
  ├─ qualityContract
  ├─ visualEvidence
  ├─ ambiguityRegistry
  ├─ cvnssNamingMap
  ├─ materials
  ├─ componentTree
  ├─ geometryAst
  └─ sculptPipeline
  ↓
Three.js code generator
  ↓
Browser preview / JSON export / JS export / ChatGPT prompt
```

## Cách chạy cục bộ

Do Three.js dùng ES module, nên chạy qua local HTTP server:

```bash
python -m http.server 8000
```

Mở:

```text
http://localhost:8000
```

## Đưa lên GitHub Pages

1. Tạo repository mới.
2. Đẩy toàn bộ nội dung thư mục này lên nhánh `main`.
3. Mở `Settings → Pages`.
4. Chọn `Deploy from a branch`.
5. Chọn `main` và `/ (root)`.
6. Lưu cấu hình.

Không cần npm, Vite, Webpack hay bước build.

## Chế độ hoạt động

Phiên bản 1.0 dùng baseline offline deterministic:

- tách foreground bằng alpha hoặc khoảng cách màu nền ở bốn góc;
- ước lượng silhouette theo các lát cắt dọc;
- trích màu trội;
- đo mật độ biên và đối xứng;
- sinh `silhouette-extrude` làm geometry lõi;
- thêm primitive phụ nếu tên đối tượng gợi ý tàu, ô tô, máy bay, chai hoặc cây.

Đây là **procedural approximation**, không phải photogrammetry và không khẳng định tái dựng chính xác phần khuất từ một ảnh.

## CVNSS4.0

Công cụ dùng trực tiếp file:

```text
assets/cvnss4_0_converter.pro.v5_0.audit_safe.js
```

Các tên sinh ra được chuyển bằng:

```javascript
CVNSSConverter.fromCqn('tạo mô hình').cvss
```

Ví dụ:

```text
tạo mô hình      → taor moy hihl
tạo vật liệu     → taor vatf liwf
nhóm gốc         → nhomj gocb
vật liệu chính   → vatf liwf chihj
```

Sau đó được chuẩn hóa thành JavaScript identifier an toàn:

```text
taor_moy_hihl
nhomj_gocb
vatf_liwf_chihj
```

## JSON cho ChatGPT/Codex

Tab `Prompt + JSON cho ChatGPT` tạo một gói hoàn chỉnh yêu cầu AI:

- giữ nguyên định danh CVNSS4.0;
- tôn trọng `ambiguityRegistry`;
- không giả vờ phần khuất là dữ liệu đo;
- trả lại JSON đã chỉnh sửa + mã Three.js ES module.

## Hạn chế hiện tại

- Chưa dùng depth model, normal model hoặc neural image-to-3D.
- Một ảnh không xác định duy nhất phần lưng, đáy hoặc độ dày thật.
- Semantic classification hiện dựa trên tên đối tượng + đặc trưng hình học đơn giản.
- Three.js được nạp từ CDN, nên preview cần Internet. Phần phân tích ảnh, sinh JSON và CVNSS4.0 vẫn chạy cục bộ trong trình duyệt.

## Hướng nâng cấp

- Segment Anything / object mask.
- Monocular depth + surface normal.
- Multi-view consistency.
- Visual critic loop.
- Geometry Oracle.
- Compiler backend cho Three.js / Blender / GLTF / OpenSCAD.

## License

MIT.
