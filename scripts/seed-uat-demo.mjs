#!/usr/bin/env node
// Generates an idempotent SQLite/D1 seed file for UAT (homepage sections, categories, and sample architectural projects)
// strictly aligned with docs/contracts/schema.sqlite.sql and DESIGN.md / OD-01=C.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function sqlStr(v) {
  if (v === null || v === undefined) return 'NULL';
  return `'${String(v).replaceAll("'", "''")}'`;
}

export function generateUatSeedSql(nowMs = Date.now()) {
  const cats = [
    { id: '10000000-0000-4000-8000-000000000001', code: 'biet-thu', label: 'Biệt thự', sort: 1 },
    { id: '10000000-0000-4000-8000-000000000002', code: 'nha-pho', label: 'Nhà phố', sort: 2 },
    { id: '10000000-0000-4000-8000-000000000003', code: 'can-ho', label: 'Căn hộ & Penthouse', sort: 3 },
    { id: '10000000-0000-4000-8000-000000000004', code: 'noi-that', label: 'Nội thất', sort: 4 },
    { id: '10000000-0000-4000-8000-000000000005', code: 'thuong-mai', label: 'Thương mại', sort: 5 }
  ];

  const projects = [
    {
      id: '30000000-0000-4000-8000-000000000101',
      mediaId: '20000000-0000-4000-8000-000000000101',
      pmId: '40000000-0000-4000-8000-000000000101',
      code: 'KGX-01',
      slug: 'lavida-residences-vung-tau',
      title: 'Lavida Residences — Biệt thự nghỉ dưỡng nhiệt đới & Nội thất gỗ Óc Chó',
      catId: cats[0].id,
      location: 'Đường 3/2, TP. Vũng Tàu',
      area: 360,
      year: 2025,
      condition: 'Đã bàn giao',
      summary: 'Biệt thự nhiệt đới đón gió biển với giếng trời đối lưu trung tâm và toàn bộ hệ nội thất gỗ Óc Chó chế tác tại xưởng KGX 2.500m².',
      body: {
        schemaVersion: 1,
        blocks: [
          { type: 'heading2', text: 'Bối cảnh & Định hướng kiến trúc' },
          { type: 'paragraph', text: 'Tọa lạc tại khu đô thị ven biển TP. Vũng Tàu, công trình được nghiên cứu kỹ hướng nắng Tây và luồng gió biển để tổ chức khoảng đệm xanh hai lớp.' },
          { type: 'heading2', text: 'Chế tác nội thất đồng bộ tại xưởng 2.500m²' },
          { type: 'paragraph', text: 'Toàn bộ hệ tủ bếp, vách ốp và đồ rời sử dụng cốt ván chống ẩm E0 kết hợp gỗ Óc Chó sấy tiêu chuẩn, được gia chủ nghiệm thu mộc thô trước khi sơn hoàn thiện 5 lớp.' }
        ]
      },
      climate: 'Giếng trời đối lưu kết hợp hệ lam gỗ chắn bức xạ nhiệt hướng Tây, giảm nhiệt tự nhiên 3–4°C.',
      materials: ['Gỗ Óc Chó Bắc Mỹ FAS', 'Đá Marble tự nhiên', 'Cốt ván chống ẩm chuẩn E0', 'Phụ kiện Blum'],
      services: ['thiet-ke-kien-truc', 'thiet-ke-noi-that', 'thi-cong']
    },
    {
      id: '30000000-0000-4000-8000-000000000102',
      mediaId: '20000000-0000-4000-8000-000000000102',
      pmId: '40000000-0000-4000-8000-000000000102',
      code: 'KGX-02',
      slug: 'the-river-sky-penthouse-thu-thiem',
      title: 'The River Sky Penthouse — Không gian sống tinh giản ven sông Sài Gòn',
      catId: cats[2].id,
      location: 'Thủ Thiêm, TP. Hồ Chí Minh',
      area: 295,
      year: 2025,
      condition: 'Hoàn thiện nội thất',
      summary: 'Tổ chức mặt bằng mở hướng sông, cân bằng giữa đá tự nhiên, gỗ tự nhiên và hệ chiếu sáng kiến trúc.',
      body: {
        schemaVersion: 1,
        blocks: [
          { type: 'heading2', text: 'Tổ chức không gian mở' },
          { type: 'paragraph', text: 'Mặt bằng căn penthouse được tái cấu trúc để phòng khách, phòng ăn và đảo bếp liên thông trọn vẹn về phía tầm nhìn sông Sài Gòn.' }
        ]
      },
      climate: 'Hệ rèm chống nắng hai lớp kết hợp thông gió cơ khí thu hồi nhiệt.',
      materials: ['Veneer gỗ Sồi hun khói', 'Đá Travertine', 'Sơn hiệu ứng khoáng chất'],
      services: ['thiet-ke-noi-that', 'thi-cong']
    },
    {
      id: '30000000-0000-4000-8000-000000000103',
      mediaId: '20000000-0000-4000-8000-000000000103',
      pmId: '40000000-0000-4000-8000-000000000103',
      code: 'KGX-03',
      slug: 'nha-pho-nhiet-doi-hai-chau-da-nang',
      title: 'Nhà phố Nhiệt đới Hải Châu — Khoảng thở xanh giữa lòng đô thị',
      catId: cats[1].id,
      location: 'Quận Hải Châu, TP. Đà Nẵng',
      area: 240,
      year: 2024,
      condition: 'Thiết kế & Thi công trọn gói',
      summary: 'Giải pháp mặt tiền gạch bông gió và sân trong giúp ngôi nhà phố ba tầng luôn tràn ngập ánh sáng tự nhiên.',
      body: {
        schemaVersion: 1,
        blocks: [
          { type: 'heading2', text: 'Giải pháp cho nhà ống đô thị' },
          { type: 'paragraph', text: 'Khoảng thông tầng kết hợp cầu thang xương cá thép mảnh đưa ánh sáng tự nhiên len lỏi xuống tận tầng trệt.' }
        ]
      },
      climate: 'Mặt tiền hai lớp cản nắng gắt miền Trung và tạo hành lang đối lưu gió tự nhiên.',
      materials: ['Bê tông trần', 'Gạch bông gió thủ công', 'Gỗ Sồi tự nhiên'],
      services: ['thiet-ke-kien-truc', 'thi-cong']
    },
    {
      id: '30000000-0000-4000-8000-000000000104',
      mediaId: '20000000-0000-4000-8000-000000000104',
      pmId: '40000000-0000-4000-8000-000000000104',
      code: 'KGX-04',
      slug: 'biet-thu-vuon-binh-duong',
      title: 'Biệt thự Vườn Bình Dương — Kiến trúc mái dốc đương đại & Hồ cảnh quan',
      catId: cats[0].id,
      location: 'TP. Thủ Dầu Một, Bình Dương',
      area: 420,
      year: 2025,
      condition: 'Đã bàn giao',
      summary: 'Không gian ở đa thế hệ kết nối trực tiếp với sân vườn nhiệt đới và hồ nước điều hòa vi khí hậu.',
      body: {
        schemaVersion: 1,
        blocks: [
          { type: 'heading2', text: 'Kết nối con người và thiên nhiên' },
          { type: 'paragraph', text: 'Hệ hiên rộng bao quanh khối nhà chính giúp che mưa nắng hiệu quả và mở rộng không gian sinh hoạt chung ra sân vườn.' }
        ]
      },
      climate: 'Mái hiên sâu 2,4m kết hợp hồ cảnh quan làm mát không khí trước khi vào nhà.',
      materials: ['Đá ong xám', 'Gỗ Teak ngoài trời', 'Kính hộp Low-E'],
      services: ['thiet-ke-kien-truc', 'thiet-ke-noi-that', 'thi-cong']
    }
  ];

  const sections = {
    hero: {
      schemaVersion: 1,
      title: 'Kiến tạo không gian sống bền vững từ giải pháp vi khí hậu & xưởng chế tác riêng.',
      description: 'Không Gian Xanh (KGX) là đơn vị tư vấn thiết kế kiến trúc, thi công xây dựng và sản xuất nội thất trọn gói một đầu mối — bảo toàn trọn vẹn tỷ lệ bản vẽ đến từng chi tiết mộc tại nhà xưởng 2.500m².',
      featuredProjectIds: projects.map(p => p.id),
      pillars: [
        { label: 'Hành trình', value: 'Từ 2011', sub: 'TP.HCM • Vũng Tàu • Đà Nẵng' },
        { label: 'Chế tác nội bộ', value: '2.500 m²', sub: 'Xưởng mộc CNC & Sơn 5 lớp' },
        { label: 'Cam kết kỹ thuật', value: '5 – 10 Năm', sub: 'Bảo hành kết cấu & Nội thất' }
      ],
      slides: []
    },
    services: {
      schemaVersion: 1,
      title: 'Một đầu mối chịu trách nhiệm xuyên suốt.',
      description: 'Kiến trúc sư chủ trì phối hợp trực tiếp cùng Kỹ sư kết cấu và Quản đốc nhà xưởng ngay từ bản phác thảo đầu tiên — triệt tiêu hoàn toàn độ vênh giữa bản vẽ 3D và công trình thực tế.',
      items: [
        {
          title: 'Thiết kế Kiến trúc',
          description: 'Phân tích vi khí hậu nhiệt đới, tổ chức thông gió tự nhiên, ánh sáng và mặt bằng công năng đa thế hệ cho biệt thự, nhà phố và công trình nghỉ dưỡng.'
        },
        {
          title: 'Thiết kế Nội thất',
          description: 'Đồng bộ ngôn ngữ kiến trúc, lựa chọn vật liệu gỗ tự nhiên, đá và ánh sáng; chi tiết hóa bản vẽ sản xuất đến từng milimet.'
        },
        {
          title: 'Thi công Xây dựng & Nội thất Trọn gói',
          description: 'Quản lý thi công một đầu mối từ phần thô đến chế tác lắp đặt nội thất tại xưởng 2.500m², nghiệm thu mộc minh bạch trước khi sơn.'
        }
      ]
    },
    about: {
      schemaVersion: 1,
      title: 'Mười lăm năm kiên định với giá trị thật của không gian ở.',
      description: 'Ra đời năm 2011, Không Gian Xanh phát triển mô hình khép kín Thiết kế – Xây dựng – Xưởng chế tác nội thất tại TP.HCM, Bà Rịa – Vũng Tàu và Đà Nẵng, lấy giải pháp vi khí hậu nhiệt đới và độ bền vật liệu làm thước đo chất lượng.',
      philosophies: [
        {
          code: 'Triết lý kiến trúc',
          title: 'Tổ chức Vi khí hậu Tự nhiên',
          description: 'Phân tích hướng nắng gắt và luồng gió biển/đô thị để bố trí giếng trời đối lưu, khoảng đệm xanh và hệ lam chắn bức xạ nhiệt hiệu quả.'
        },
        {
          code: 'Năng lực chế tác',
          title: 'Xưởng Mộc Nội bộ 2.500m²',
          description: 'Chủ động dây chuyền CNC, dán cạnh không đường line PUR và phòng sơn 5 lớp tiêu chuẩn cao — không qua trung gian thương mại.'
        },
        {
          code: 'Cam kết minh bạch',
          title: 'Dự toán BOQ & Nghiệm thu Mộc',
          description: 'Bóc tách định lượng rõ ràng từng mã cốt ván E0, đá tự nhiên, phụ kiện; mời Gia chủ nghiệm thu mộc thô tại xưởng trước khi lắp đặt.'
        }
      ],
      testimonials: [
        {
          name: 'Gia đình Anh Minh & Chị Thảo',
          context: 'Biệt thự Lavida Residences, TP. Vũng Tàu • 360 m²',
          quote: 'Điều gia đình tôi trân trọng nhất ở KGX là sự đồng bộ tuyệt đối giữa bản vẽ của Kiến trúc sư và chất lượng tủ gỗ Óc Chó lắp đặt thực tế.'
        },
        {
          name: 'Anh Hoàng Quốc Bảo',
          context: 'The River Sky Penthouse, Thủ Thiêm, TP.HCM • 295 m²',
          quote: 'Tôi trực tiếp xuống xưởng 2.500m² nghiệm thu phần mộc thô và kiểm tra từng tấm cốt ván chống ẩm E0 trước khi sơn hoàn thiện.'
        }
      ]
    },
    factory: {
      schemaVersion: 1,
      title: 'Kiểm chứng sự chuyển hóa từ khung bê tông thô đến không gian hoàn thiện.',
      description: 'Mỗi chi tiết mộc đều trải qua kiểm định độ ẩm 8–12%, xử lý cốt gỗ đạt chuẩn phát thải Formaldehyde E0 an toàn sức khỏe trước khi xuất xưởng lắp đặt tại công trình.',
      beforeMediaId: null,
      afterMediaId: null,
      beforeAlt: 'Hiện trạng khung xây thô',
      afterAlt: 'Hoàn thiện bàn giao thực tế',
      specifications: [
        { label: 'Tiêu chuẩn cốt ván', value: 'An Cường E0 / Gỗ Óc Chó FAS', description: 'Độ ẩm sấy tiêu chuẩn kháng cong vênh khí hậu nhiệt đới ẩm.' },
        { label: 'Công nghệ gia công', value: 'CNC Nesting & Dán cạnh PUR', description: 'Đường keo chống thấm bền bỉ, độ chính xác lắp dựng cao.' },
        { label: 'Hoàn thiện bề mặt', value: 'Buồng sơn Tĩnh điện 5 Lớp', description: 'Giữ nguyên tom gỗ tự nhiên và chống trầy xước bề mặt.' },
        { label: 'Quy trình nghiệm thu', value: 'Kiểm định đa cấp độ', description: 'Nghiệm thu mộc thô tại xưởng, lắp đặt chuẩn xác và bàn giao bảo hành.' }
      ]
    },
    contact: {
      schemaVersion: 1,
      title: 'Trò chuyện trực tiếp cùng Kiến trúc sư chủ trì',
      description: 'Mời bạn ghé thăm văn phòng hoặc trực tiếp tham quan nhà xưởng sản xuất nội thất 2.500m² của Không Gian Xanh trước khi quyết định phương án đầu tư.',
      hotline: '0909 888 234',
      email: 'lienhe@khonggianxanh.vn',
      zaloUrl: 'https://zalo.me/0909888234',
      privacyNotice: 'Thông tin được bảo mật và chỉ sử dụng để Kiến trúc sư Không Gian Xanh liên hệ tư vấn.',
      offices: [
        { name: 'Văn phòng TP. Hồ Chí Minh', address: 'Số 248 Nguyễn Công Trứ, Quận 1 & KĐT Vạn Phúc, TP. Thủ Đức', phone: '028 3553 2468', mapUrl: null },
        { name: 'Văn phòng Bà Rịa — Vũng Tàu', address: 'Số 24 Bế Văn Đàn, Phường Tam Thắng, TP. Vũng Tàu', phone: '0909 888 234', mapUrl: null },
        { name: 'Văn phòng TP. Đà Nẵng & Xưởng 2.500m²', address: 'Quận Hải Châu, TP. Đà Nẵng • Nhà xưởng chế tác: Hóc Môn & Bà Rịa', phone: '0909 888 234', mapUrl: null }
      ]
    }
  };

  const lines = ['-- KGX UAT Demo Seed (idempotent, aligned with schema.sqlite.sql & DESIGN.md)'];

  for (const c of cats) {
    lines.push(
      `INSERT OR IGNORE INTO project_categories(id, code, label, sort_order) VALUES (${sqlStr(c.id)}, ${sqlStr(c.code)}, ${sqlStr(c.label)}, ${c.sort});`
    );
  }

  for (const [key, doc] of Object.entries(sections)) {
    lines.push(
      `INSERT INTO homepage_sections(section_key, schema_version, content_document, revision, updated_at) VALUES (${sqlStr(key)}, 1, ${sqlStr(JSON.stringify(doc))}, 1, ${nowMs}) ON CONFLICT(section_key) DO UPDATE SET content_document=excluded.content_document, updated_at=excluded.updated_at;`
    );
  }

  for (let i = 0; i < projects.length; i++) {
    const p = projects[i];
    const pubAt = nowMs - (projects.length - i) * 60_000;
    lines.push(
      `INSERT OR IGNORE INTO media_assets(id, source_kind, private_source_key, original_filename, detected_type, byte_size, width, height, default_alt, status, revision, created_at, updated_at) VALUES (${sqlStr(p.mediaId)}, 'UPLOAD', ${sqlStr(`seed/${p.slug}.jpg`)}, ${sqlStr(`${p.slug}.jpg`)}, 'image/jpeg', 12000, 1600, 1000, ${sqlStr(p.title)}, 'READY', 0, ${pubAt}, ${pubAt});`
    );
    lines.push(
      `INSERT OR IGNORE INTO projects(id, project_code, slug, title, category_id, location, area_m2, completion_year, condition_label, summary, body_document, climate_concept, materials_document, status, published_at, revision, created_at, updated_at) VALUES (${sqlStr(p.id)}, ${sqlStr(p.code)}, ${sqlStr(p.slug)}, ${sqlStr(p.title)}, ${sqlStr(p.catId)}, ${sqlStr(p.location)}, ${p.area}, ${p.year}, ${sqlStr(p.condition)}, ${sqlStr(p.summary)}, ${sqlStr(JSON.stringify(p.body))}, ${sqlStr(p.climate)}, ${sqlStr(JSON.stringify(p.materials))}, 'PUBLISHED', ${pubAt}, 1, ${pubAt}, ${pubAt});`
    );
    lines.push(
      `INSERT OR IGNORE INTO project_media(id, project_id, media_id, usage, sort_order, contextual_alt) VALUES (${sqlStr(p.pmId)}, ${sqlStr(p.id)}, ${sqlStr(p.mediaId)}, 'COVER', 0, ${sqlStr(p.title)});`
    );
    lines.push(
      `INSERT OR IGNORE INTO homepage_project_refs(section_key, project_id, slot_path) VALUES ('hero', ${sqlStr(p.id)}, ${sqlStr(`/featuredProjectIds/${i}`)});`
    );
    for (const svc of p.services) {
      lines.push(
        `INSERT OR IGNORE INTO project_services(project_id, service_code) VALUES (${sqlStr(p.id)}, ${sqlStr(svc)});`
      );
    }
  }

  const menuGroups = [
    {
      id: '50000000-0000-4000-8000-000000000001',
      slug: 'dich-vu-nhom',
      title: 'Dịch Vụ',
      sort: 1,
      children: [
        {
          id: '50000000-0000-4000-8000-000000000101',
          slug: 'thiet-ke-thi-cong-kien-truc',
          title: 'Thiết Kế & Thi Công Kiến Trúc',
          targetUrl: null,
          sort: 1,
          summary: 'Giải pháp thiết kế kiến trúc đồng bộ vi khí hậu nhiệt đới, tối ưu thông gió, ánh sáng tự nhiên và bản vẽ thi công chi tiết.',
          body: '## Quy trình Thiết kế & Thi công Kiến trúc tại Không Gian Xanh\n\nKiến trúc sư chủ trì trực tiếp khảo sát hiện trạng, phân tích hướng nắng gió và tổ chức mặt bằng công năng phù hợp nếp sống gia đình Việt.\n\n## Hạng mục bàn giao\n- Hồ sơ thiết kế kiến trúc 3D và triển khai kỹ thuật thi công\n- Hồ sơ kết cấu, điện nước MEP đồng bộ\n- Giám sát tác giả và quản lý chất lượng xuyên suốt tại công trình'
        },
        {
          id: '50000000-0000-4000-8000-000000000102',
          slug: 'thiet-ke-thi-cong-xay-dung',
          title: 'Thiết Kế & Thi Công Xây Dựng',
          targetUrl: null,
          sort: 2,
          summary: 'Dịch vụ xây dựng trọn gói một đầu mối từ phần thô đến hoàn thiện và nội thất xưởng 2.500m², bảo toàn 100% tỷ lệ bản vẽ.',
          body: '## Thi công xây dựng trọn gói một đầu mối\n\nKhông Gian Xanh kiểm soát đồng bộ từ nền móng, kết cấu bê tông cốt thép đến hoàn thiện kiến trúc và sản xuất nội thất tại xưởng 2.500m².\n\n## Cam kết kỹ thuật\n- Bóc tách dự toán BOQ minh bạch vật tư ngay từ đầu\n- Nghiệm thu từng giai đoạn cùng gia chủ và kỹ sư giám sát\n- Chính sách bảo hành kết cấu và bảo trì định kỳ rõ ràng'
        }
      ]
    },
    {
      id: '50000000-0000-4000-8000-000000000002',
      slug: 'du-an-nhom',
      title: 'Dự Án',
      sort: 2,
      children: [
        {
          id: '50000000-0000-4000-8000-000000000201',
          slug: 'du-an-thiet-ke-kien-truc',
          title: 'Thiết Kế Kiến Trúc',
          targetUrl: '/?service=thiet-ke-kien-truc#cong-trinh',
          sort: 1,
          summary: 'Tuyển tập hồ sơ thiết kế kiến trúc biệt thự, nhà phố và công trình nghỉ dưỡng của Không Gian Xanh.',
          body: '## Hồ sơ Thiết kế Kiến trúc\n\nKhám phá các công trình biệt thự nhiệt đới, nhà phố đô thị được thiết kế dựa trên giải pháp vi khí hậu tự nhiên.'
        },
        {
          id: '50000000-0000-4000-8000-000000000202',
          slug: 'du-an-thiet-ke-noi-that',
          title: 'Thiết Kế Nội Thất',
          targetUrl: '/?service=thiet-ke-noi-that#cong-trinh',
          sort: 2,
          summary: 'Tuyển tập không gian nội thất gỗ tự nhiên, penthouse và biệt thự chế tác tại xưởng 2.500m².',
          body: '## Hồ sơ Thiết kế Nội thất\n\nCác công trình nội thất đồng bộ vật liệu gỗ Óc Chó, đá tự nhiên và cốt ván chống ẩm chuẩn E0.'
        },
        {
          id: '50000000-0000-4000-8000-000000000203',
          slug: 'du-an-thi-cong-hoan-thien',
          title: 'Thi Công & Hoàn Thiện',
          targetUrl: '/?service=thi-cong#cong-trinh',
          sort: 3,
          summary: 'Công trình đã thi công và bàn giao thực tế bởi đội ngũ kỹ sư và xưởng sản xuất Không Gian Xanh.',
          body: '## Hồ sơ Thi công & Hoàn thiện\n\nĐối chiếu trực tiếp độ chính xác giữa bản vẽ thiết kế và không gian hoàn thiện bàn giao cho gia chủ.'
        }
      ]
    },
    {
      id: '50000000-0000-4000-8000-000000000003',
      slug: 'tin-tuc-nhom',
      title: 'Tin Tức',
      sort: 3,
      children: [
        {
          id: '50000000-0000-4000-8000-000000000301',
          slug: 'goc-nhin-gia-chu',
          title: 'Góc Nhìn Gia Chủ',
          targetUrl: null,
          sort: 1,
          summary: 'Chia sẻ thực tế từ các gia chủ đã đồng hành cùng Không Gian Xanh trong quá trình thiết kế, nghiệm thu mộc và bàn giao nhà.',
          body: '## Ghi nhận thực tế từ các gia chủ\n\nMỗi công trình hoàn thiện là một hành trình đối thoại kỹ lưỡng giữa gia chủ và đội ngũ Kiến trúc sư.\n\n## Những giá trị gia chủ đánh giá cao\n- Sự đồng bộ giữa phối cảnh 3D và sản phẩm nội thất lắp đặt thực tế\n- Quy trình mời gia chủ nghiệm thu mộc thô trực tiếp tại xưởng 2.500m²\n- Tiến độ thi công minh bạch, kiểm soát vật liệu rõ ràng từng hạng mục'
        },
        {
          id: '50000000-0000-4000-8000-000000000302',
          slug: 'cam-nang-xay-nha',
          title: 'Cẩm Nang Xây Nhà',
          targetUrl: null,
          sort: 2,
          summary: 'Kiến thức nền tảng về chuẩn bị hồ sơ pháp lý, tối ưu vi khí hậu nhiệt đới, lựa chọn vật liệu bền vững và kiểm soát ngân sách xây dựng.',
          body: '## Chuẩn bị gì trước khi khởi công xây nhà?\n\nViệc xác định rõ nhu cầu sinh hoạt của các thành viên, diện tích sàn và ngân sách dự kiến giúp kiến trúc sư đề xuất phương án tối ưu ngay từ đầu.\n\n## Các lưu ý kỹ thuật quan trọng\n- Phân tích hướng nắng, gió để bố trí giếng trời và khoảng đệm xanh\n- Lựa chọn cốt gỗ chống ẩm đạt chuẩn E0 an toàn sức khỏe\n- Kiểm tra kỹ bảng bóc tách khối lượng BOQ trước khi ký hợp đồng thi công'
        }
      ]
    },
    {
      id: '50000000-0000-4000-8000-000000000004',
      slug: 'ho-so-bao-gia-nhom',
      title: 'Hồ Sơ & Báo Giá',
      sort: 4,
      children: [
        {
          id: '50000000-0000-4000-8000-000000000401',
          slug: 'tu-van-bao-gia-thiet-ke',
          title: 'Tư Vấn & Báo Giá Thiết Kế',
          targetUrl: null,
          sort: 1,
          summary: 'Thông tin thành phần hồ sơ bản vẽ kiến trúc – nội thất và quy trình lập báo giá thiết kế minh bạch theo loại hình công trình.',
          body: '## Thành phần hồ sơ thiết kế tiêu chuẩn\n\nHồ sơ thiết kế tại Không Gian Xanh được triển khai đầy đủ để thi công chính xác ngoài công trường và tại xưởng sản xuất.\n\n## Các bước nhận báo giá thiết kế\n- Tiếp nhận thông tin khu đất, diện tích sàn và phong cách mong muốn\n- Kiến trúc sư chủ trì trao đổi trực tiếp và đề xuất phạm vi hồ sơ phù hợp\n- Gửi bảng báo giá chi tiết và tiến độ bàn giao từng giai đoạn'
        },
        {
          id: '50000000-0000-4000-8000-000000000402',
          slug: 'tu-van-bao-gia-thi-cong',
          title: 'Tư Vấn & Báo Giá Thi Công',
          targetUrl: null,
          sort: 2,
          summary: 'Quy trình bóc tách dự toán thi công phần thô, hoàn thiện và sản xuất nội thất trực tiếp từ xưởng Không Gian Xanh 2.500m².',
          body: '## Báo giá thi công minh bạch theo hồ sơ kỹ thuật\n\nMọi hạng mục thi công xây dựng và sản xuất nội thất đều được bóc tách chi tiết theo chủng loại vật tư thực tế.\n\n## Lợi thế khi thi công đồng bộ cùng KGX\n- Sản xuất nội thất trực tiếp tại xưởng 2.500m², không qua trung gian\n- Kiểm soát chặt chẽ vật tư đầu vào và phụ kiện chính hãng\n- Hỗ trợ đặt lịch tham quan xưởng trước khi ký kết hợp đồng'
        }
      ]
    }
  ];

  lines.push(
    'CREATE TABLE IF NOT EXISTS site_menus (id TEXT PRIMARY KEY, parent_id TEXT REFERENCES site_menus(id) ON DELETE CASCADE, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, target_url TEXT, summary TEXT NOT NULL DEFAULT \'\', article_body TEXT NOT NULL DEFAULT \'\', sort_order INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1 CHECK(visible IN (0, 1)), updated_at INTEGER NOT NULL);'
  );
  lines.push(
    'CREATE INDEX IF NOT EXISTS idx_site_menus_parent_sort ON site_menus(parent_id, sort_order ASC, title ASC);'
  );

  for (const g of menuGroups) {
    lines.push(
      `INSERT OR IGNORE INTO site_menus(id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at) VALUES (${sqlStr(g.id)}, NULL, ${sqlStr(g.slug)}, ${sqlStr(g.title)}, NULL, '', '', ${g.sort}, 1, ${nowMs});`
    );
    for (const ch of g.children) {
      lines.push(
        `INSERT OR IGNORE INTO site_menus(id, parent_id, slug, title, target_url, summary, article_body, sort_order, visible, updated_at) VALUES (${sqlStr(ch.id)}, ${sqlStr(g.id)}, ${sqlStr(ch.slug)}, ${sqlStr(ch.title)}, ${sqlStr(ch.targetUrl)}, ${sqlStr(ch.summary)}, ${sqlStr(ch.body)}, ${ch.sort}, 1, ${nowMs});`
      );
    }
  }

  return lines.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const outIdx = process.argv.indexOf('--out');
  const outPath = outIdx >= 0 && process.argv[outIdx + 1] ? process.argv[outIdx + 1] : 'reports/uat-demo-seed.sql';
  const dest = path.resolve(outPath);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, generateUatSeedSql(), 'utf8');
  console.log(`Wrote UAT demo seed SQL -> ${dest}`);
}
