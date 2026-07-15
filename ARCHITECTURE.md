# Architecture Notes

## 1. Canonical IR first

Không sinh code Three.js trực tiếp từ pixel. Ảnh được chuyển thành evidence rồi mới hình thành IR:

```text
Pixel Evidence → Canonical Object IR → Geometry AST → Three.js backend
```

## 2. Deterministic offline baseline

Baseline không gọi API AI. Nó sinh một mô hình xấp xỉ có thể kiểm toán:

- silhouette extrusion;
- primitive decomposition;
- material palette;
- confidence scores;
- ambiguity registry.

## 3. CVNSS4.0 naming contract

Mọi tên runtime do generator tạo phải đi qua:

```text
CQN label → CVNSSConverter.fromCqn(...).cvss → safe JavaScript identifier
```

Tên CQN vẫn được giữ trong metadata để truy vết.

## 4. ChatGPT/Codex extension loop

```text
Canonical JSON
  ↓
ChatGPT/Codex visual reasoning
  ↓
Refined JSON + refined Three.js code
  ↓
Paste JSON back into Studio
  ↓
Preview + export
```

## 5. Trust boundary

Các phần sau không được xem là dữ liệu đo từ ảnh đơn:

- backside topology;
- true metric depth;
- absolute scale;
- hidden joints;
- internal structure.

Chúng phải nằm trong `ambiguityRegistry` hoặc `assumptions`.
