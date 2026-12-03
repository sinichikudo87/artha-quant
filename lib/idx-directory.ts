export type IdxSector =
  | 'Indeks'
  | 'Perbankan'
  | 'Telekomunikasi & Tech'
  | 'Energi & Tambang'
  | 'Konsumer & Ritel'
  | 'Industri & Infrastruktur';

export interface IdxCatalogEntry {
  symbol: string;
  code: string;
  name: string;
  sector: IdxSector;
  isIndex?: boolean;
}

export const IDX_INDICES: IdxCatalogEntry[] = [
  {
    symbol: '^JKSE',
    code: 'IHSG',
    name: 'Indeks Harga Saham Gabungan (IDX Composite)',
    sector: 'Indeks',
    isIndex: true,
  },
  {
    symbol: '^JKLQ45',
    code: 'LQ45',
    name: 'Indeks LQ45 Bursa Efek Indonesia',
    sector: 'Indeks',
    isIndex: true,
  },
];

export const IDX_STOCKS_CATALOG: IdxCatalogEntry[] = [
  { symbol: 'BBCA.JK', code: 'BBCA', name: 'Bank Central Asia Tbk', sector: 'Perbankan' },
  { symbol: 'BBRI.JK', code: 'BBRI', name: 'Bank Rakyat Indonesia (Persero) Tbk', sector: 'Perbankan' },
  { symbol: 'BMRI.JK', code: 'BMRI', name: 'Bank Mandiri (Persero) Tbk', sector: 'Perbankan' },
  { symbol: 'BBNI.JK', code: 'BBNI', name: 'Bank Negara Indonesia (Persero) Tbk', sector: 'Perbankan' },
  { symbol: 'BRIS.JK', code: 'BRIS', name: 'Bank Syariah Indonesia Tbk', sector: 'Perbankan' },
  { symbol: 'TLKM.JK', code: 'TLKM', name: 'Telkom Indonesia (Persero) Tbk', sector: 'Telekomunikasi & Tech' },
  { symbol: 'GOTO.JK', code: 'GOTO', name: 'GoTo Gojek Tokopedia Tbk', sector: 'Telekomunikasi & Tech' },
  { symbol: 'ISAT.JK', code: 'ISAT', name: 'Indosat Ooredoo Hutchison Tbk', sector: 'Telekomunikasi & Tech' },
  { symbol: 'EXCL.JK', code: 'EXCL', name: 'XL Axiata Tbk', sector: 'Telekomunikasi & Tech' },
  { symbol: 'AMMN.JK', code: 'AMMN', name: 'Amman Mineral Internasional Tbk', sector: 'Energi & Tambang' },
  { symbol: 'BREN.JK', code: 'BREN', name: 'Barito Renewables Energy Tbk', sector: 'Energi & Tambang' },
  { symbol: 'ADRO.JK', code: 'ADRO', name: 'Alamtri Resources Indonesia Tbk', sector: 'Energi & Tambang' },
  { symbol: 'ANTM.JK', code: 'ANTM', name: 'Aneka Tambang Tbk', sector: 'Energi & Tambang' },
  { symbol: 'PGAS.JK', code: 'PGAS', name: 'Perusahaan Gas Negara Tbk', sector: 'Energi & Tambang' },
  { symbol: 'PTBA.JK', code: 'PTBA', name: 'Bukit Asam Tbk', sector: 'Energi & Tambang' },
  { symbol: 'UNTR.JK', code: 'UNTR', name: 'United Tractors Tbk', sector: 'Industri & Infrastruktur' },
  { symbol: 'ASII.JK', code: 'ASII', name: 'Astra International Tbk', sector: 'Industri & Infrastruktur' },
  { symbol: 'TPIA.JK', code: 'TPIA', name: 'Chandra Asri Pacific Tbk', sector: 'Industri & Infrastruktur' },
  { symbol: 'ICBP.JK', code: 'ICBP', name: 'Indofood CBP Sukses Makmur Tbk', sector: 'Konsumer & Ritel' },
  { symbol: 'INDF.JK', code: 'INDF', name: 'Indofood Sukses Makmur Tbk', sector: 'Konsumer & Ritel' },
  { symbol: 'UNVR.JK', code: 'UNVR', name: 'Unilever Indonesia Tbk', sector: 'Konsumer & Ritel' },
  { symbol: 'KLBF.JK', code: 'KLBF', name: 'Kalbe Farma Tbk', sector: 'Konsumer & Ritel' },
  { symbol: 'ACES.JK', code: 'ACES', name: 'Aspirasi Hidup Indonesia Tbk', sector: 'Konsumer & Ritel' },
];

const CODE_TO_IDX_SYMBOL = new Map<string, string>([
  ['IHSG', '^JKSE'],
  ['JKSE', '^JKSE'],
  ['IDX', '^JKSE'],
  ['LQ45', '^JKLQ45'],
  ...IDX_STOCKS_CATALOG.map((item) => [item.code, item.symbol] as [string, string]),
]);

export function resolveIdxAlias(raw: string): string {
  const upper = raw.trim().toUpperCase();
  return CODE_TO_IDX_SYMBOL.get(upper) ?? upper;
}

export function isIdxSymbol(symbol: string): boolean {
  const upper = symbol.toUpperCase();
  return upper.endsWith('.JK') || upper === '^JKSE' || upper === '^JKLQ45';
}
