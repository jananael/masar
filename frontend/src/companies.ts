import type { JobSearch } from "./api";

type Field = "chemical" | "mechanical" | "electrical" | "civil" | "software" | "business";

export interface Company {
  name: string;
  country: string;
  url: string;
  about: string;
  fields: Field[];
}

const company = (country: string, name: string, url: string, about: string, ...fields: Field[]): Company =>
  ({ country, name, url, about, fields });

/** Chosen by hand. Being listed does not mean that a company has an opening. */
const COMPANIES: Company[] = [
  company("JO", "Arab Potash Company", "https://www.arabpotash.com", "Potash and fertilizers", "chemical", "mechanical", "electrical"),
  company("JO", "Jordan Phosphate Mines Company", "https://www.jpmc.com.jo", "Phosphate mining and fertilizers", "chemical", "mechanical", "electrical"),
  company("JO", "Jordan Petroleum Refinery Company", "https://www.jopetrol.com.jo", "Oil refining", "chemical", "mechanical", "electrical"),
  company("JO", "Jordan Bromine Company", "https://www.jordanbromine.com", "Bromine and specialty chemicals", "chemical", "mechanical"),
  company("JO", "Hikma Pharmaceuticals", "https://www.hikma.com", "Medicines", "chemical", "business"),
  company("JO", "Dar Al Dawa", "https://www.dadgroup.com", "Medicines", "chemical"),
  company("JO", "Royal Scientific Society", "https://www.rss.jo", "Applied research and testing", "chemical", "civil", "electrical", "software"),
  company("JO", "Consolidated Consultants Group", "https://group-cc.com", "Engineering consultancy", "civil", "mechanical", "electrical"),
  company("JO", "Estarta Solutions", "https://www.estarta.com", "IT services", "software"),
  company("JO", "ProgressSoft", "https://www.progressoft.com", "Payment software", "software"),
  company("JO", "Mawdoo3", "https://mawdoo3.com", "Arabic content and technology", "software", "business"),
  company("JO", "Umniah", "https://www.umniah.com", "Telecommunications", "electrical", "software", "business"),
  company("JO", "Arab Bank", "https://www.arabbank.com", "Banking", "business", "software"),
  company("PS", "Birzeit Pharmaceutical Company", "https://www.bpc.ps", "Medicines", "chemical"),
  company("PS", "Jerusalem Pharmaceuticals", "https://www.jepharm.ps", "Medicines", "chemical"),
  company("PS", "Sinokrot Global Group", "https://www.sinokrot.com", "Food manufacturing and trade", "chemical", "mechanical", "business"),
  company("PS", "EXALT Technologies", "https://www.exalt.ps", "Software development", "software"),
  company("PS", "Foothill Technology Solutions", "https://www.foothillsolutions.com", "Software development", "software"),
  company("PS", "Jawwal", "https://www.jawwal.ps", "Telecommunications", "electrical", "software", "business"),
  company("PS", "Bank of Palestine", "https://www.bankofpalestine.com", "Banking", "business", "software"),
  company("PS", "PADICO Holding", "https://www.padico.com", "Investment", "business"),
  company("SA", "Maaden", "https://www.maaden.com", "Mining and metals", "chemical", "mechanical", "electrical"),
  company("SA", "ACWA Power", "https://www.acwapower.com", "Power and water desalination", "chemical", "mechanical", "electrical"),
  company("AE", "ADNOC", "https://www.adnoc.ae", "Oil, gas and petrochemicals", "chemical", "mechanical", "electrical"),
  company("AE", "Emirates Global Aluminium", "https://www.ega.ae", "Aluminium production", "chemical", "mechanical", "electrical"),
  company("AE", "e&", "https://www.eand.com", "Telecommunications and technology", "software", "electrical", "business"),
  company("QA", "QAFCO", "https://www.qafco.qa", "Fertilizers", "chemical", "mechanical"),
  company("KW", "EQUATE", "https://www.equate.com", "Petrochemicals", "chemical", "mechanical"),
  company("KW", "Kuwait National Petroleum Company", "https://www.knpc.com", "Oil refining", "chemical", "mechanical", "electrical"),
  company("BH", "Bapco Energies", "https://www.bapcoenergies.com", "Oil, gas and refining", "chemical", "mechanical", "electrical"),
  company("OM", "OQ", "https://oq.com", "Energy and chemicals", "chemical", "mechanical", "electrical"),
  company("EG", "EVA Pharma", "https://www.evapharma.com", "Medicines", "chemical"),
  company("EG", "Elsewedy Electric", "https://www.elsewedyelectric.com", "Cables and energy projects", "electrical", "mechanical"),
  company("EG", "Orascom Construction", "https://orascom.com", "Construction and infrastructure", "civil", "mechanical", "electrical"),
  company("EG", "EFG Holding", "https://efgholding.com", "Financial services", "business"),
  company("DE", "BASF", "https://www.basf.com", "Chemicals", "chemical", "mechanical", "electrical"),
  company("DE", "Evonik", "https://www.evonik.com", "Specialty chemicals", "chemical"),
  company("DE", "Siemens", "https://www.siemens.com", "Industrial technology", "electrical", "mechanical", "software"),
  company("GB", "Johnson Matthey", "https://matthey.com", "Catalysts and process technology", "chemical"),
  company("US", "Honeywell", "https://www.honeywell.com", "Industrial automation", "chemical", "mechanical", "electrical", "software"),
];

const WORDS: Record<Field, RegExp> = {
  chemical: /chemi|process|petro|pharma|refin|material|food|water|environment/i,
  mechanical: /mechan|mechatron|manufactur|industrial|maintenance|aero|automotive/i,
  electrical: /electr|power|energy|telecom|embedded|mechatron/i,
  civil: /civil|construct|structur|architect|survey/i,
  software: /software|develop|program|react|python|java|front.?end|back.?end|full.?stack|\bit\b|\bai\b|data|cyber|security|network|computer|machine learning|\bqa\b/i,
  business: /market|financ|account|business|sales|\bhr\b|human resources|bank|econom|management/i,
};

/** Companies in the searched field and country. Without a field, every company in the country. */
export function companiesFor({ q, country }: JobSearch): Company[] {
  const fields = (Object.keys(WORDS) as Field[]).filter((field) => WORDS[field].test(q));
  if (fields.length === 0 && (q || !country)) return [];
  return COMPANIES.filter(
    (c) =>
      (!country || c.country === country) &&
      (fields.length === 0 || c.fields.some((field) => fields.includes(field))),
  );
}
