export interface TypeMultiplierItem {
  code: string;
  label: string;
  multiplier: number;
}

export interface StyleMultiplierItem {
  code: string;
  label: string;
  subtitle: string;
  multiplier: number;
}

export interface MaterialGradeItem {
  code: string;
  label: string;
  description: string;
  designRatePerM2: number;
  buildRatePerM2: number;
}

export interface ScopeOptionItem {
  code: 'design-only' | 'interior-turnkey' | 'full-architecture-build';
  label: string;
  description: string;
  buildFactor: number;
  applyTurnkeyDiscount: boolean;
}

export interface EstimatorPriceVersionRecord {
  id: number;
  versionCode: string;
  baseFeeVnd: number;
  baseDesignPerM2: number;
  baseBuildPerM2: number;
  typeMultipliers: TypeMultiplierItem[];
  styleMultipliers: StyleMultiplierItem[];
  materialGrades: MaterialGradeItem[];
  scopeOptions: ScopeOptionItem[];
  turnkeyDiscountPct: number;
  effectiveDate: string;
  notes: string;
}

export interface EstimatorUserInput {
  projectType: string;
  areaM2: number;
  style: string;
  materialGrade: string;
  scope: string;
}

export interface EstimatorBreakdownItem {
  code: string;
  label: string;
  sharePct: number;
  amountVnd: number;
}

export interface EstimatorCalculationResult {
  versionId: number;
  versionCode: string;
  effectiveDate: string;
  inputs: {
    projectType: string;
    projectTypeLabel: string;
    areaM2: number;
    style: string;
    styleLabel: string;
    materialGrade: string;
    materialGradeLabel: string;
    scope: string;
    scopeLabel: string;
  };
  designFeeGrossVnd: number;
  discountVnd: number;
  designFeeNetVnd: number;
  constructionFeeVnd: number;
  estimatedTotalVnd: number;
  rangeMinVnd: number;
  rangeMaxVnd: number;
  designTimeline: string;
  constructionTimeline: string;
  breakdown: EstimatorBreakdownItem[];
  influencingFactors: string[];
  disclaimer: string;
}

function roundToMillion(val: number): number {
  return Math.round(val / 1_000_000) * 1_000_000;
}

export function calculateEstimate(
  version: EstimatorPriceVersionRecord,
  rawInput: EstimatorUserInput
): EstimatorCalculationResult {
  const areaM2 = Math.max(30, Math.min(2000, Math.round(Number(rawInput.areaM2) || 140)));

  const typeItem =
    version.typeMultipliers.find((t) => t.code === rawInput.projectType) ||
    version.typeMultipliers[0];

  const styleItem =
    version.styleMultipliers.find((s) => s.code === rawInput.style) ||
    version.styleMultipliers[0];

  const gradeItem =
    version.materialGrades.find((g) => g.code === rawInput.materialGrade) ||
    version.materialGrades[0];

  const scopeItem =
    version.scopeOptions.find((sc) => sc.code === rawInput.scope) ||
    version.scopeOptions[1] ||
    version.scopeOptions[0];

  const combinedMult = typeItem.multiplier * styleItem.multiplier;
  const designRate = gradeItem.designRatePerM2 || version.baseDesignPerM2;
  const buildRate = gradeItem.buildRatePerM2 || version.baseBuildPerM2;

  const designFeeGrossVnd = roundToMillion(
    version.baseFeeVnd + areaM2 * designRate * combinedMult
  );

  let constructionFeeVnd = 0;
  let discountVnd = 0;

  if (scopeItem.code !== 'design-only') {
    constructionFeeVnd = roundToMillion(
      areaM2 * buildRate * combinedMult * scopeItem.buildFactor
    );
    if (scopeItem.applyTurnkeyDiscount && version.turnkeyDiscountPct > 0) {
      discountVnd = roundToMillion(
        (designFeeGrossVnd * version.turnkeyDiscountPct) / 100
      );
    }
  }

  const designFeeNetVnd = Math.max(0, designFeeGrossVnd - discountVnd);
  const estimatedTotalVnd = designFeeNetVnd + constructionFeeVnd;
  const rangeMinVnd = roundToMillion(estimatedTotalVnd * 0.92);
  const rangeMaxVnd = roundToMillion(estimatedTotalVnd * 1.08);

  const designTimeline =
    areaM2 > 280
      ? '22 — 32 ngày làm việc'
      : areaM2 > 150
        ? '16 — 24 ngày làm việc'
        : '12 — 18 ngày làm việc';

  const constructionTimeline =
    scopeItem.code === 'design-only'
      ? 'Bàn giao hồ sơ kỹ thuật & BOQ (chưa gồm thi công)'
      : scopeItem.code === 'full-architecture-build'
        ? areaM2 > 280
          ? '5,5 — 7,5 tháng (Xây dựng + Nội thất)'
          : '4,0 — 5,5 tháng (Xây dựng + Nội thất)'
        : areaM2 > 280
          ? '40 — 55 ngày sản xuất & lắp đặt'
          : '25 — 38 ngày sản xuất & lắp đặt';

  let breakdown: EstimatorBreakdownItem[] = [];
  if (scopeItem.code === 'design-only') {
    breakdown = [
      {
        code: 'concept-2d-3d',
        label: 'Quy hoạch mặt bằng công năng 2D & Phối cảnh 3D',
        sharePct: 45,
        amountVnd: roundToMillion(estimatedTotalVnd * 0.45),
      },
      {
        code: 'tech-drawings',
        label: 'Hồ sơ bản vẽ kỹ thuật thi công & Điện nước (M&E)',
        sharePct: 35,
        amountVnd: roundToMillion(estimatedTotalVnd * 0.35),
      },
      {
        code: 'boq-material',
        label: 'Trình mẫu vật liệu thật (Material Board) & Dự toán BOQ',
        sharePct: 20,
        amountVnd: Math.max(
          0,
          estimatedTotalVnd -
            roundToMillion(estimatedTotalVnd * 0.45) -
            roundToMillion(estimatedTotalVnd * 0.35)
        ),
      },
    ];
  } else if (scopeItem.code === 'full-architecture-build') {
    const b1 = roundToMillion(estimatedTotalVnd * 0.42);
    const b2 = roundToMillion(estimatedTotalVnd * 0.34);
    const b3 = roundToMillion(estimatedTotalVnd * 0.14);
    const b4 = Math.max(0, estimatedTotalVnd - b1 - b2 - b3);
    breakdown = [
      {
        code: 'structure-finishing',
        label: 'Thi công kết cấu phần thô, chống thấm & hoàn thiện cơ bản',
        sharePct: 42,
        amountVnd: b1,
      },
      {
        code: 'bespoke-millwork',
        label: 'Sản xuất nội thất gỗ may đo tại xưởng KGX 2.500m²',
        sharePct: 34,
        amountVnd: b2,
      },
      {
        code: 'stone-lighting-me',
        label: 'Đá tự nhiên/nung kết, hệ chiếu sáng CRI>95 & thiết bị M&E',
        sharePct: 14,
        amountVnd: b3,
      },
      {
        code: 'loose-furniture',
        label: 'Đồ rời (Sofa, bàn ăn, giường bọc da/vải) & Rèm mành',
        sharePct: 10,
        amountVnd: b4,
      },
    ];
  } else {
    const b1 = roundToMillion(estimatedTotalVnd * 0.18);
    const b2 = roundToMillion(estimatedTotalVnd * 0.48);
    const b3 = roundToMillion(estimatedTotalVnd * 0.20);
    const b4 = Math.max(0, estimatedTotalVnd - b1 - b2 - b3);
    breakdown = [
      {
        code: 'fitout-ceiling-me',
        label: 'Cải tạo trần, sàn, sơn hiệu ứng & hệ thống chiếu sáng M&E',
        sharePct: 18,
        amountVnd: b1,
      },
      {
        code: 'bespoke-millwork',
        label: 'Hệ tủ liền tường & đồ gỗ chế tác trực tiếp tại xưởng KGX',
        sharePct: 48,
        amountVnd: b2,
      },
      {
        code: 'stone-glass-hardware',
        label: 'Đá ốp bếp/vách, kính kiến trúc & phụ kiện Blum/Hafele',
        sharePct: 20,
        amountVnd: b3,
      },
      {
        code: 'loose-decor',
        label: 'Nội thất rời may đo (Sofa, bàn ăn, giường) & Rèm cửa',
        sharePct: 14,
        amountVnd: b4,
      },
    ];
  }

  return {
    versionId: version.id,
    versionCode: version.versionCode,
    effectiveDate: version.effectiveDate,
    inputs: {
      projectType: typeItem.code,
      projectTypeLabel: typeItem.label,
      areaM2,
      style: styleItem.code,
      styleLabel: styleItem.label,
      materialGrade: gradeItem.code,
      materialGradeLabel: gradeItem.label,
      scope: scopeItem.code,
      scopeLabel: scopeItem.label,
    },
    designFeeGrossVnd,
    discountVnd,
    designFeeNetVnd,
    constructionFeeVnd,
    estimatedTotalVnd,
    rangeMinVnd,
    rangeMaxVnd,
    designTimeline,
    constructionTimeline,
    breakdown,
    influencingFactors: [
      'Hiện trạng bàn giao thực tế (nhà thô, hoàn thiện cơ bản hay cải tạo đập phá kết cấu cũ).',
      'Mật độ đồ gỗ liền tường, độ phức tạp chi tiết CNC/uốn cong và chủng loại phụ kiện thông minh.',
      'Điều kiện vận chuyển thi công (hẻm nhỏ nội đô, quy định giờ thi công ban quản lý tòa nhà Penthouse/Căn hộ).',
      'Khối lượng thiết bị điện tử gia dụng, điều hòa âm trần nối ống gió (VRV/Multi) và giải pháp Smarthome.',
    ],
    disclaimer:
      'Số liệu khái toán được tính tự động từ bảng đơn giá xưởng Không Gian Xanh (' +
      version.versionCode +
      ', hiệu lực ' +
      version.effectiveDate +
      ') nhằm giúp Gia chủ định hướng ngân sách ban đầu. Dự toán chính thức (BOQ) sẽ được lập miễn phí sau khi Kiến trúc sư khảo sát đo đạc thực tế.',
  };
}
