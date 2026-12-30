"use server";
import {ownRecoveryOrigin,isOwnRecoveryInvoice,specialRecoveryMetadata,returnQuantityLimits} from '@/lib/fiscal-recovery-special';

import { createAdminClient } from "@/lib/supabase/admin";
import { fiscalUnit, validateFiscalLines } from "@/lib/fiscal-item-values";
import { getNuvemLocalToken } from "@/lib/nuvem-local";
import {isGopRecoveryCandidate} from '@/lib/fiscal-recovery-client';
import {reserveGopPilot,completeGopPilot,pilotActionResult,type GopPilotContext} from '@/lib/fiscal-recovery.server';
import { isStoreModuleEnabledForStore } from "@/lib/store-modules.server";
import { getAuthorizedDepositTransferOriginAction, getAuthorizedShipmentOriginAction, getImportedDemonstrationOriginAction, getImportedNFeOriginAction, getTenantIdByStore, getTenantTransferStoreAction } from "@/lib/actions/fiscal-db.actions";

type NFeEnvironment = "homologation" | "production";

type NFeCustomerAddress = {
    logradouro?: string | null;
    numero?: string | null;
    complemento?: string | null;
    bairro?: string | null;
    cidade?: string | null;
    uf?: string | null;
    cep?: string | null;
    codigo_municipio_ibge?: string | null;
    codigo_municipio?: string | null;
    inscricao_estadual?: string | null;
    ind_ie_dest?: number | null;
};

type NFeOperation = "sale" | "bonus" | "return" | "shipment" | "transfer" | "advanced";
type NFeBonusPurpose = "Bonificacao" | "Brinde" | "Doacao";
type NFeShipmentPurpose =
    | "Remessa para conserto"
    | "Retorno de conserto"
    | "Remessa em garantia - Índio"
    | "Retorno de garantia"
    | "Remessa para demonstracao"
    | "Retorno de demonstracao";
type NFeTransferPurpose =
    | "Transferencia entre filiais"
    | "Transferencia para deposito"
    | "Retorno de deposito";

type NFeAdvancedConfig = {
    audit_confirmed?: boolean;
    natureza_operacao?: string;
    tipo_nfe?: 0 | 1;
    finalidade_nfe?: 1 | 2 | 3 | 4;
    ind_pres?: number;
    ind_intermed?: 0 | 1;
    ind_final?: 0 | 1;
    meio_pagamento?: string;
    mod_frete?: number;
    transportadora?: {
        nome?: string;
        cpf_cnpj?: string;
        volumes?: number;
    };
    intermediador?: {
        cnpj?: string;
        id_cadastro?: string;
    };
    valor_frete?: number;
    valor_seguro?: number;
    valor_desconto?: number;
    valor_outras_despesas?: number;
    inf_cpl?: string;
    inf_ad_fisco?: string;
};

type NFeSaleInput = {
    recoveryDraftId?:string;
    storeId: number;
    environment?: NFeEnvironment;
    saleId?: number;
    operation?: NFeOperation;
    finalidade_bonus?: NFeBonusPurpose;
    finalidade_remessa?: NFeShipmentPurpose;
    finalidade_transferencia?: NFeTransferPurpose;
    destinationStoreId?: number;
    referenceKey?: string;
    advanced?: NFeAdvancedConfig;
    cliente?: {
        nome?: string | null;
        cpf_cnpj?: string | null;
        email?: string | null;
        endereco?: NFeCustomerAddress;
    };
    itens?: FiscalItem[];
    valor_total?: number;
    pagamentos?: {
        forma_pagamento?: string | null;
        meio?: string | null;
        valor_pago?: number | null;
        valor?: number | null;
    }[];
};

type SaleItemRow = {
    id: number;
    product_id: number | null;
    descricao: string | null;
    quantidade: number;
    valor_unitario: number;
    valor_total_item: number;
};

type FiscalItem = {
    codigo: string;
    descricao: string;
    ncm: string;
    cest?: string | null;
    cfop?: string | null;
    unidade: string;
    quantidade: number;
    valor_unitario: number;
    valor_total: number;
    origem?: number | null;
    csosn?: string | null;
    cbenef?: string | null;
    ipi_cst?: string | null;
    ipi_cenq?: string | null;
    ipi_base?: number | null;
    ipi_aliquota?: number | null;
    ipi_valor?: number | null;
    pis_cst?: string | null;
    pis_base?: number | null;
    pis_aliquota?: number | null;
    pis_valor?: number | null;
    cofins_cst?: string | null;
    cofins_base?: number | null;
    cofins_aliquota?: number | null;
    cofins_valor?: number | null;
    icms_base?: number | null;
    icms_aliquota?: number | null;
    icms_valor?: number | null;
    icms_mod_bc?: number | null;
};

type NFeStoreData = {
    id?: number | null;
    cnpj?: string | number | null;
    razao_social?: string | null;
    name?: string | null;
    inscricao_estadual?: string | number | null;
    codigo_municipio_ibge?: string | number | null;
    cep?: string | number | null;
    street?: string | null;
    number?: string | null;
    neighborhood?: string | null;
    city?: string | null;
    state?: string | null;
    email?: string | null;
    phone?: string | null;
    whatsapp?: string | null;
    nfe_serie?: string | number | null;
    regime_tributario?: string | number | null;
    rt_cnpj?: string | number | null;
    responsavel_tecnico_cnpj?: string | number | null;
    rt_contato?: string | null;
    responsavel_tecnico_nome?: string | null;
    rt_email?: string | null;
    rt_fone?: string | number | null;
    csrt_id_homologation?: string | number | null;
    csrt_id_production?: string | number | null;
    csrt_token_homologation?: string | null;
    csrt_token_production?: string | null;
};

type NuvemLocalCompany = {
    nome_razao_social?: string | null;
    nome_fantasia?: string | null;
    inscricao_estadual?: string | number | null;
    endereco?: {
        logradouro?: string | null;
        numero?: string | null;
        bairro?: string | null;
        cidade?: string | null;
        uf?: string | null;
        cep?: string | number | null;
        codigo_municipio?: string | number | null;
    } | null;
};

function cleanDigits(value?: string | number | null) {
    return String(value ?? "").replace(/\D/g, "");
}

function cleanText(value?: string | null) {
    return String(value ?? "").trim();
}

function normalizeCityName(value?: string | null) {
    return cleanText(value)
        .replace(/\s*[-/]\s*[A-Z]{2}$/i, "")
        .trim();
}

function normalizeFiscalUnit(value?: string | null) {
    const normalized = cleanText(value)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toUpperCase();

    const map: Record<string, string> = {
        UNIDADE: "UN",
        UN: "UN",
        UNITARIO: "UN",
        PEC: "PC",
        PECA: "PC",
        PEÇAS: "PC",
        PECA_UNITARIA: "PC",
        PAR: "PAR",
        PARES: "PAR",
        CAIXA: "CX",
        CX: "CX",
        KIT: "KIT",
        JOGO: "JG",
        JG: "JG",
    };

    if (normalized.startsWith("PECA")) return "PC";

    return map[normalized] || normalized.slice(0, 6) || "UN";
}

function stringifyProviderError(result: any) {
    const candidates = [
        result?.error?.message,
        result?.message,
        result?.title,
        result?.detail,
        result?.error_description,
    ].filter(Boolean);

    const details = [
        result?.error?.details,
        result?.error?.errors,
        result?.errors,
        result?.validation_errors,
        result?.detalhes,
    ].filter(Boolean);

    if (candidates.length || details.length) {
        return [
            ...candidates.map(String),
            ...details.map((detail) => typeof detail === "string" ? detail : JSON.stringify(detail)),
        ].join(" - ");
    }

    return JSON.stringify(result);
}

function money(value?: number | string | null) {
    return Number(Number(value || 0).toFixed(2));
}

function moneyText(value?: number | string | null) {
    return money(value).toFixed(2);
}

function leftPad(value: string | number, length: number) {
    return String(value ?? "").replace(/\D/g, "").padStart(length, "0").slice(-length);
}

function getSaoPauloIssuedAt() {
    return new Date()
        .toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" })
        .replace(" ", "T") + "-03:00";
}

function calculateNFeCheckDigit(keyWithoutDigit: string) {
    const digits = cleanDigits(keyWithoutDigit);
    let weight = 2;
    let sum = 0;

    for (let index = digits.length - 1; index >= 0; index--) {
        sum += Number(digits[index]) * weight;
        weight = weight === 9 ? 2 : weight + 1;
    }

    const mod = sum % 11;
    const digit = 11 - mod;
    return digit >= 10 ? 0 : digit;
}

function buildNFeAccessKey(params: {
    cUF: number | string;
    issuedAt: string;
    cnpj: string;
    serie: number;
    numero: number;
    tpEmis?: number;
    cNF: string | number;
}) {
    const issued = new Date(params.issuedAt);
    const year = String(issued.getFullYear()).slice(-2);
    const month = String(issued.getMonth() + 1).padStart(2, "0");
    const keyWithoutDigit = [
        leftPad(params.cUF, 2),
        `${year}${month}`,
        leftPad(params.cnpj, 14),
        "55",
        leftPad(params.serie, 3),
        leftPad(params.numero, 9),
        leftPad(params.tpEmis || 1, 1),
        leftPad(params.cNF, 8),
    ].join("");

    return `${keyWithoutDigit}${calculateNFeCheckDigit(keyWithoutDigit)}`;
}

function generateNFeRandomCode(storeId: number, serie: number, number: number) {
    const seed = `${storeId}${serie}${number}${Date.now()}`;
    return cleanDigits(seed).slice(-8).padStart(8, "0");
}

function getNuvemLocalBaseUrl(environment: NFeEnvironment) {
    return environment === "homologation"
        ? (process.env.NUVEMFISCAL_HOM_URL || "https://api.sandbox.nuvemfiscal.com.br")
        : (process.env.NUVEMFISCAL_PROD_URL || "https://api.nuvemfiscal.com.br");
}

function mapPaymentMethod(method?: string | null) {
    const normalized = cleanText(method).toLowerCase();
    if (/^\d{2}$/.test(normalized)) return normalized;
    if (normalized.includes("pix")) return "17";
    if (normalized.includes("dinheiro")) return "01";
    if (normalized.includes("debito") || normalized.includes("débito")) return "04";
    if (normalized.includes("credito") || normalized.includes("crédito") || normalized.includes("cartao") || normalized.includes("cartão") || normalized.includes("bonuscred")) return "03";
    if (normalized.includes("boleto")) return "15";
    if (normalized.includes("carne") || normalized.includes("carnê") || normalized.includes("loja")) return "05";
    return "99";
}

function buildPayments(pagamentos: any[] | null | undefined, total: number) {
    const rows = pagamentos?.length
        ? pagamentos.map((p) => ({
            tPag: mapPaymentMethod(p.forma_pagamento || p.meio),
            vPag: money(p.valor_pago ?? p.valor),
        }))
        : [{ tPag: "01", vPag: total }];

    const sum = money(rows.reduce((acc, row) => acc + row.vPag, 0));
    const diff = money(total - sum);
    if (rows.length > 0 && diff !== 0) {
        rows[rows.length - 1].vPag = money(rows[rows.length - 1].vPag + diff);
    }

    return rows;
}

function distributeTotalAdjustment(totalAdjustment: number, items: FiscalItem[], valorProdutos: number) {
    const value = money(totalAdjustment);
    if (value <= 0 || valorProdutos <= 0 || items.length === 0) {
        return items.map(() => 0);
    }

    let allocated = 0;
    return items.map((item, index) => {
        if (index === items.length - 1) {
            return money(value - allocated);
        }

        const share = money((value * item.valor_total) / valorProdutos);
        allocated = money(allocated + share);
        return share;
    });
}

function assertStoreReadyForNFe(store: NFeStoreData) {
    const missing: string[] = [];

    if (!cleanDigits(store.cnpj)) {
        missing.push("CNPJ");
    }
    if (!cleanText(store.razao_social || store.name)) {
        missing.push("razao social");
    }
    if (!cleanDigits(store.inscricao_estadual)) {
        missing.push("inscricao estadual");
    }
    if (!cleanDigits(store.codigo_municipio_ibge)) {
        missing.push("codigo IBGE do municipio");
    }
    if (!cleanDigits(store.cep)) {
        missing.push("CEP");
    }
    if (!cleanText(store.street)) {
        missing.push("logradouro");
    }
    if (!cleanText(store.number)) {
        missing.push("numero");
    }
    if (!cleanText(store.neighborhood)) {
        missing.push("bairro");
    }
    if (!cleanText(store.city)) {
        missing.push("cidade");
    }
    if (!cleanText(store.state)) {
        missing.push("UF");
    }

    if (missing.length > 0) {
        throw new Error(`Dados fiscais da loja incompletos para NF-e: ${missing.join(", ")}. Complete em Configuracoes > Dados da loja.`);
    }
}

async function hydrateStoreFiscalDataFromNuvemLocal(
    supabase: any,
    storeId: number,
    store: NFeStoreData,
    environment: NFeEnvironment,
) {
    const cnpj = cleanDigits(store.cnpj);
    if (!cnpj) return store;

    const missingLocalAddress =
        !cleanText(store.street) ||
        !cleanText(store.number) ||
        !cleanText(store.neighborhood) ||
        !cleanText(store.city) ||
        !cleanText(store.state) ||
        !cleanDigits(store.cep) ||
        !cleanDigits(store.codigo_municipio_ibge) ||
        !cleanDigits(store.inscricao_estadual);

    if (!missingLocalAddress) return store;

    try {
        const token = await getNuvemLocalToken(environment);
        const response = await fetch(`${getNuvemLocalBaseUrl(environment)}/empresas/${cnpj}`, {
            headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) return store;

        const company = await response.json() as NuvemLocalCompany;
        const address = company.endereco || {};
        const patch: Partial<NFeStoreData> = {};

        if (!cleanText(store.razao_social) && cleanText(company.nome_razao_social)) patch.razao_social = cleanText(company.nome_razao_social);
        if (!cleanText(store.name) && cleanText(company.nome_fantasia)) patch.name = cleanText(company.nome_fantasia);
        if (!cleanDigits(store.inscricao_estadual) && cleanDigits(company.inscricao_estadual)) patch.inscricao_estadual = cleanDigits(company.inscricao_estadual);
        if (!cleanDigits(store.codigo_municipio_ibge) && cleanDigits(address.codigo_municipio)) patch.codigo_municipio_ibge = cleanDigits(address.codigo_municipio);
        if (!cleanDigits(store.cep) && cleanDigits(address.cep)) patch.cep = cleanDigits(address.cep);
        if (!cleanText(store.street) && cleanText(address.logradouro)) patch.street = cleanText(address.logradouro);
        if (!cleanText(store.number) && cleanText(address.numero)) patch.number = cleanText(address.numero);
        if (!cleanText(store.neighborhood) && cleanText(address.bairro)) patch.neighborhood = cleanText(address.bairro);
        if (!cleanText(store.city) && cleanText(address.cidade)) patch.city = cleanText(address.cidade);
        if (!cleanText(store.state) && cleanText(address.uf)) patch.state = cleanText(address.uf).toUpperCase();

        if (Object.keys(patch).length === 0) return store;

        await supabase
            .from("stores")
            .update(patch)
            .eq("id", storeId);

        return { ...store, ...patch };
    } catch (error) {
        console.warn("[NF-e] Nao foi possivel complementar dados da loja pela Nuvem Local:", error);
        return store;
    }
}

function buildDest(customer: any, override?: NFeSaleInput["cliente"]) {
    const address = override?.endereco || {};
    const customerDocument = customer?.person_type === 'PJ' ? customer?.cnpj : customer?.cpf;
    const doc = cleanDigits(override?.cpf_cnpj || customerDocument || customer?.cnpj || customer?.cpf);
    const nome = cleanText(override?.nome || customer?.razao_social || customer?.full_name);
    const uf = cleanText(address.uf || customer?.uf).toUpperCase();
    const codigoMunicipio = cleanDigits(address.codigo_municipio_ibge || address.codigo_municipio || customer?.codigo_municipio_ibge || customer?.codigo_municipio);
    const cep = cleanDigits(address.cep || customer?.cep);
    const logradouro = cleanText(address.logradouro || customer?.rua);
    const numero = cleanText(address.numero || customer?.numero);
    const bairro = cleanText(address.bairro || customer?.bairro);
    const cidade = normalizeCityName(address.cidade || customer?.cidade);

    if (doc.length !== 11 && doc.length !== 14) {
        throw new Error("CPF/CNPJ do destinatario e obrigatorio para NF-e.");
    }
    if (!nome) {
        throw new Error("Nome do destinatario e obrigatorio para NF-e.");
    }
    if (!logradouro || !numero || !bairro || !cidade || !uf || !cep || !codigoMunicipio) {
        throw new Error("Endereco completo do destinatario e obrigatorio para NF-e. Inclua tambem o codigo IBGE do municipio.");
    }

    const ie = cleanDigits(address.inscricao_estadual || customer?.inscricao_estadual);
    const indIeDest = [1, 2, 9].includes(Number(address.ind_ie_dest))
        ? Number(address.ind_ie_dest)
        : ie ? 1 : 9;

    return {
        CNPJ: doc.length === 14 ? doc : undefined,
        CPF: doc.length === 11 ? doc : undefined,
        xNome: nome,
        enderDest: {
            xLgr: logradouro,
            nro: numero,
            xCpl: cleanText(address.complemento || customer?.complemento) || undefined,
            xBairro: bairro,
            cMun: Number(codigoMunicipio),
            xMun: cidade,
            UF: uf,
            CEP: cep,
            cPais: "1058",
            xPais: "BRASIL",
        },
        indIEDest: indIeDest,
        ...(indIeDest === 1 && ie ? { IE: ie } : {}),
        email: cleanText(override?.email || customer?.email) || undefined,
    };
}

type RtcMvpContext = {
    model: 55 | 65;
    finality: 1 | 2 | 3 | 4;
    cfop: string;
    sameState: boolean;
};

const RTC_IBS_UF_RATE = 0.10;
const RTC_IBS_MUN_RATE = 0;
const RTC_CBS_RATE = 0.90;

function shouldSendRtcMvpGroup(
    environment: NFeEnvironment,
    context?: RtcMvpContext
) {
    if (!["homologation", "production"].includes(environment)) return false;
    if (!context) return true;

    if (context.model === 65) {
        return context.finality === 1 && context.sameState;
    }

    return (
        context.model === 55 &&
        (
            (context.finality === 1 && ["5101", "5102", "6101", "6102"].includes(context.cfop)) ||
            (context.finality === 4 && ["5202", "6202"].includes(context.cfop))
        )
    );
}

function buildRtcMvpItemImposto(
    environment: NFeEnvironment,
    context?: RtcMvpContext,
    baseValue?: number
) {
    if (!shouldSendRtcMvpGroup(environment, context)) return {};

    const vBC = money(baseValue);
    const vIBSUF = money(vBC * RTC_IBS_UF_RATE / 100);
    const vIBSMun = money(vBC * RTC_IBS_MUN_RATE / 100);
    const vIBS = money(vIBSUF + vIBSMun);
    const vCBS = money(vBC * RTC_CBS_RATE / 100);

    return {
        IBSCBS: {
            CST: "000",
            cClassTrib: "000001",
            gIBSCBS: {
                vBC: moneyText(vBC),
                gIBSUF: {
                    pIBSUF: "0.10",
                    vIBSUF: moneyText(vIBSUF),
                },
                gIBSMun: {
                    pIBSMun: "0",
                    vIBSMun: moneyText(vIBSMun),
                },
                vIBS: moneyText(vIBS),
                gCBS: {
                    pCBS: "0.90",
                    vCBS: moneyText(vCBS),
                },
            },
        },
    };
}

function buildRtcMvpTotal(
    environment: NFeEnvironment,
    context?: RtcMvpContext,
    baseValue?: number
) {
    if (!shouldSendRtcMvpGroup(environment, context)) return {};

    const vBCIBSCBS = money(baseValue);
    const vIBSUF = money(vBCIBSCBS * RTC_IBS_UF_RATE / 100);
    const vIBSMun = money(vBCIBSCBS * RTC_IBS_MUN_RATE / 100);
    const vIBS = money(vIBSUF + vIBSMun);
    const vCBS = money(vBCIBSCBS * RTC_CBS_RATE / 100);

    return {
        IBSCBSTot: {
            vBCIBSCBS: moneyText(vBCIBSCBS),
            gIBS: {
                gIBSUF: {
                    vDif: 0,
                    vDevTrib: 0,
                    vIBSUF: moneyText(vIBSUF),
                },
                gIBSMun: {
                    vDif: 0,
                    vDevTrib: 0,
                    vIBSMun: moneyText(vIBSMun),
                },
                vIBS: moneyText(vIBS),
                vCredPres: 0,
                vCredPresCondSus: 0,
            },
            gCBS: {
                vDif: 0,
                vDevTrib: 0,
                vCBS: moneyText(vCBS),
                vCredPres: 0,
                vCredPresCondSus: 0,
            },
        },
    };
}
function buildItemTax(item: FiscalItem, csosn: "102" | "400" = "102") {
    return {
        ICMS: {
            // The Nuvem Local DTO groups CSOSN 102/103/300/400 under ICMSSN102.
            ICMSSN102: {
                orig: Number(item.origem ?? 0),
                CSOSN: csosn,
            },
        },
        PIS: {
            PISOutr: {
                CST: "99",
                vBC: 0,
                pPIS: 0,
                vPIS: 0,
            },
        },
        COFINS: {
            COFINSOutr: {
                CST: "99",
                vBC: 0,
                pCOFINS: 0,
                vCOFINS: 0,
            },
        },
    };
}

function buildReturnItemTax(item: FiscalItem) {
    const rate = Number(item.icms_aliquota || 0);
    if (rate > 0 && Number(item.icms_valor || 0) > 0) {
        const base = money(item.icms_base || item.valor_total);
        return {
            ICMS: {
                ICMSSN900: {
                    orig: Number(item.origem ?? 0),
                    CSOSN: "900",
                    modBC: Number(item.icms_mod_bc ?? 3),
                    vBC: base,
                    pICMS: moneyText(rate),
                    vICMS: moneyText(item.icms_valor),
                },
            },
            PIS: { PISOutr: { CST: "99", vBC: 0, pPIS: 0, vPIS: 0 } },
            COFINS: { COFINSOutr: { CST: "99", vBC: 0, pCOFINS: 0, vCOFINS: 0 } },
        };
    }

    return buildItemTax(item, "102");
}

function buildWarrantyShipmentItemTax(item: FiscalItem) {
    const rate = Number(item.icms_aliquota || 0);
    if (rate > 0 && Number(item.icms_valor || 0) > 0) {
        const base = money(item.icms_base || item.valor_total);
        return {
            ICMS: {
                ICMSSN900: {
                    orig: Number(item.origem ?? 0),
                    CSOSN: "900",
                    modBC: Number(item.icms_mod_bc ?? 3),
                    vBC: base,
                    pICMS: moneyText(rate),
                    vICMS: moneyText(item.icms_valor),
                },
            },
            PIS: { PISOutr: { CST: "99", vBC: 0, pPIS: 0, vPIS: 0 } },
            COFINS: { COFINSOutr: { CST: "99", vBC: 0, pCOFINS: 0, vCOFINS: 0 } },
        };
    }

    return buildItemTax(item, "400");
}

function buildAdvancedItemTax(item: FiscalItem) {
    const csosn = cleanDigits(item.csosn) || "102";
    const supportedCsosn = ["101", "102", "103", "201", "202", "203", "300", "400", "500", "900"];
    if (!supportedCsosn.includes(csosn)) {
        throw new Error(`CSOSN ${csosn} nao suportado na operacao assistida.`);
    }

    const origem = Number(item.origem ?? 0);
    if (!Number.isInteger(origem) || origem < 0 || origem > 8) {
        throw new Error(`Origem da mercadoria invalida no item ${item.descricao}.`);
    }

    const zeroSt = {
        modBCST: 4,
        pMVAST: 0,
        pRedBCST: 0,
        vBCST: 0,
        pICMSST: 0,
        vICMSST: 0,
    };
    const icms = csosn === "101"
        ? { ICMSSN101: { orig: origem, CSOSN: csosn, pCredSN: 0, vCredICMSSN: 0 } }
        : csosn === "201"
            ? { ICMSSN201: { orig: origem, CSOSN: csosn, ...zeroSt, pCredSN: 0, vCredICMSSN: 0 } }
            : csosn === "202" || csosn === "203"
                ? { ICMSSN202: { orig: origem, CSOSN: csosn, ...zeroSt } }
                : csosn === "500"
                    ? {
                        ICMSSN500: {
                            orig: origem,
                            CSOSN: csosn,
                            vBCSTRet: 0,
                            pST: 0,
                            vICMSSubstituto: 0,
                            vICMSSTRet: 0,
                            vBCFCPSTRet: 0,
                            pFCPSTRet: 0,
                            vFCPSTRet: 0,
                        },
                    }
                    : csosn === "900"
                        ? {
                            ICMSSN900: {
                                orig: origem,
                                CSOSN: csosn,
                                modBC: 3,
                                vBC: 0,
                                pRedBC: 0,
                                pICMS: 0,
                                vICMS: 0,
                                ...zeroSt,
                                pCredSN: 0,
                                vCredICMSSN: 0,
                            },
                        }
                        : { ICMSSN102: { orig: origem, CSOSN: csosn } };

    const ipiCst = leftPad(item.ipi_cst || "", 2);
    const hasIpi = Boolean(cleanDigits(item.ipi_cst))
        || Number(item.ipi_base || 0) > 0
        || Number(item.ipi_aliquota || 0) > 0
        || Number(item.ipi_valor || 0) > 0;
    const nonTaxedIpi = ["01", "02", "03", "04", "05", "51", "52", "53", "54", "55"];
    const taxedIpi = ["00", "49", "50", "99"];
    let ipi: Record<string, unknown> | undefined;
    if (hasIpi) {
        if (!nonTaxedIpi.includes(ipiCst) && !taxedIpi.includes(ipiCst)) {
            throw new Error(`CST de IPI invalido no item ${item.descricao}.`);
        }
        const cEnq = leftPad(item.ipi_cenq || "999", 3);
        ipi = nonTaxedIpi.includes(ipiCst)
            ? { cEnq, IPINT: { CST: ipiCst } }
            : {
                cEnq,
                IPITrib: {
                    CST: ipiCst,
                    vBC: money(item.ipi_base),
                    pIPI: money(item.ipi_aliquota),
                    vIPI: money(item.ipi_valor),
                },
            };
    }

    return {
        ICMS: icms,
        PIS: {
            PISOutr: {
                CST: leftPad(item.pis_cst || "99", 2),
                vBC: money(item.pis_base),
                pPIS: money(item.pis_aliquota),
                vPIS: money(item.pis_valor),
            },
        },
        COFINS: {
            COFINSOutr: {
                CST: leftPad(item.cofins_cst || "99", 2),
                vBC: money(item.cofins_base),
                pCOFINS: money(item.cofins_aliquota),
                vCOFINS: money(item.cofins_valor),
            },
        },
        ...(ipi ? { IPI: ipi } : {}),
    };
}

function buildOutputSnapshot(total: number, store: NFeStoreData, customer: any, issuedAt: string) {
    return {
        direction: "output",
        data_emissao: issuedAt,
        valor_total: total,
        emitente_nome: store.razao_social || store.name || null,
        emitente_cnpj: cleanDigits(store.cnpj),
        destinatario_nome: customer?.razao_social || customer?.full_name || customer?.nome || null,
        destinatario_cnpj: cleanDigits(customer?.person_type === 'PJ' ? customer?.cnpj : (customer?.cpf || customer?.cpf_cnpj)) || null,
    };
}

async function getNextNFeNumber(
    supabase: any,
    organizationId: string,
    storeId: number,
    serie: number,
    environment: NFeEnvironment,
) {
    const { data, error } = await supabase.rpc("get_next_nfe_number", {
        p_org_id: organizationId,
        p_store_id: storeId,
        p_serie: serie,
        p_environment: environment,
    });

    if (error || !data) {
        console.error("[NFe Otica] Erro ao obter numeracao:", error);
        throw new Error("Nao foi possivel obter numeracao da NF-e. Execute a migration_nfe_sequence.sql antes de emitir.");
    }

    return Number(data);
}

async function ensureNFeSequenceAtLeast(
    supabase: any,
    organizationId: string,
    storeId: number,
    serie: number,
    number: number,
    environment: NFeEnvironment,
) {
    if (!Number.isFinite(number) || number <= 0) return;

    const { error } = await supabase
        .from("nfe_sequences")
        .upsert({
            organization_id: organizationId,
            store_id: storeId,
            serie,
            environment,
            last_number: number,
            updated_at: new Date().toISOString(),
        }, { onConflict: "organization_id,store_id,serie,environment" });

    if (error) {
        console.warn("[NFe Otica] Nao foi possivel ajustar sequencia apos rejeicao:", error);
    }
}

function extractNFeNumberFromAccessKey(accessKey?: string | null) {
    const key = cleanDigits(accessKey);
    if (key.length !== 44) return null;
    const number = Number(key.slice(25, 34));
    return Number.isFinite(number) && number > 0 ? number : null;
}

function buildNFeInfRespTec(store: NFeStoreData, cnpjEmit: string, environment: NFeEnvironment) {
    const isProduction = environment === "production";
    const rtCnpj = cleanDigits(
        process.env.NFE_RT_CNPJ ||
        store.rt_cnpj ||
        store.responsavel_tecnico_cnpj ||
        cnpjEmit
    );
    const rtContato = cleanText(
        process.env.NFE_RT_CONTATO ||
        store.rt_contato ||
        store.responsavel_tecnico_nome ||
        store.razao_social ||
        store.name ||
        "Responsavel Tecnico"
    ).slice(0, 60);
    const rtEmail = cleanText(
        process.env.NFE_RT_EMAIL ||
        store.rt_email ||
        store.email ||
        "suporte@gestao-otica.local"
    );
    const rtFone = cleanDigits(
        process.env.NFE_RT_FONE ||
        store.rt_fone ||
        store.phone ||
        store.whatsapp ||
        "0000000000"
    );
    const idCSRT = cleanDigits(
        (isProduction ? store.csrt_id_production : store.csrt_id_homologation) ||
        (isProduction ? process.env.NFE_CSRT_ID_PRODUCTION : process.env.NFE_CSRT_ID_HOMOLOGATION)
    );
    const CSRT = cleanText(
        (isProduction ? store.csrt_token_production : store.csrt_token_homologation) ||
        (isProduction ? process.env.NFE_CSRT_TOKEN_PRODUCTION : process.env.NFE_CSRT_TOKEN_HOMOLOGATION)
    );

    if (!idCSRT || !CSRT) {
        throw new Error("CSRT da NF-e nao configurado. Configure idCSRT e token CSRT de NF-e; CSC de NFC-e nao e valido para NF-e modelo 55.");
    }

    return {
        CNPJ: rtCnpj || cnpjEmit,
        xContato: rtContato,
        email: rtEmail,
        fone: rtFone || "0000000000",
        ...(idCSRT && CSRT ? { idCSRT: Number(idCSRT), CSRT } : {}),
    };
}

function logNFePayloadDiagnostic(payload: any, accessKey: string, sources: { idCSRT: "store" | "env"; csrt: "store" | "env"; rtCnpj: "env" | "store" | "emitente" }) {
    const infNFe = payload?.infNFe || {};
    const resp = infNFe.infRespTec || {};
    console.log("[NFe Otica] Payload diagnostico:", JSON.stringify({
        ambiente: payload?.ambiente,
        modelo: infNFe.ide?.mod,
        chave_calculada: accessKey,
        ide: {
            cUF: infNFe.ide?.cUF,
            cNF: infNFe.ide?.cNF,
            serie: infNFe.ide?.serie,
            nNF: infNFe.ide?.nNF,
            tpAmb: infNFe.ide?.tpAmb,
            cDV: infNFe.ide?.cDV,
        },
        emit: {
            CNPJ: infNFe.emit?.CNPJ,
            IE: infNFe.emit?.IE,
            UF: infNFe.emit?.enderEmit?.UF,
        },
        infRespTec: {
            CNPJ: resp.CNPJ,
            xContato: resp.xContato,
            email: resp.email,
            fone: resp.fone,
            idCSRT: resp.idCSRT,
            has_CSRT_raw: Object.prototype.hasOwnProperty.call(resp, "CSRT"),
            CSRT_length: typeof resp.CSRT === "string" ? resp.CSRT.length : null,
            has_hashCSRT: Object.prototype.hasOwnProperty.call(resp, "hashCSRT"),
        },
        sources,
    }, null, 2));
}

function getNFePayloadDiagnosticSources(store: NFeStoreData, environment: NFeEnvironment) {
    const isProduction = environment === "production";
    const storeIdCSRT = isProduction ? store.csrt_id_production : store.csrt_id_homologation;
    const storeCSRT = isProduction ? store.csrt_token_production : store.csrt_token_homologation;

    return {
        idCSRT: cleanDigits(storeIdCSRT) ? "store" as const : "env" as const,
        csrt: cleanText(storeCSRT) ? "store" as const : "env" as const,
        rtCnpj: process.env.NFE_RT_CNPJ
            ? "env" as const
            : cleanDigits(store.rt_cnpj || store.responsavel_tecnico_cnpj)
                ? "store" as const
                : "emitente" as const,
    };
}

async function fetchXmlContent(xmlUrl?: string | null) {
    if (!xmlUrl) return null;
    try {
        const response = await fetch(xmlUrl);
        if (!response.ok) return null;
        return await response.text();
    } catch {
        return null;
    }
}

async function ensureNoActiveNFeForSale(
    supabase: any,
    organizationId: string,
    storeId: number,
    saleId: number,
    environment: NFeEnvironment,
) {
    const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id")
        .eq("organization_id", organizationId)
        .eq("store_id", storeId)
        .eq("work_order_id", saleId)
        .eq("tipo_documento", "NFe")
        .eq("direction", "output")
        .eq("environment", environment)
        .in("status", ["draft", "processing", "authorized"])
        .limit(1)
        .maybeSingle();

    if (error) {
        throw new Error("Nao foi possivel validar duplicidade de NF-e para esta venda.");
    }

    if (data) {
        throw new Error(`Ja existe NF-e ativa em ${environment === "production" ? "producao" : "homologacao"} para esta venda.`);
    }
}

async function ensureReturnQuantitiesAreAvailable(
    supabase: any,
    organizationId: string,
    storeId: number,
    accessKey: string,
    environment: NFeEnvironment,
    originItems: Array<Pick<FiscalItem, "codigo" | "quantidade">>,
    requestedItems: Array<Pick<FiscalItem, "codigo" | "quantidade" | "descricao">>,
    ownOrigin:string|null = null,
) {
    const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("payload_json")
        .eq("organization_id", organizationId)
        .eq("store_id", storeId)
        .eq("tipo_documento", "NFe")
        .eq("direction", "output")
        .eq("environment", environment)
        .contains("payload_json", { _entry_access_key: accessKey })
        .in("status", ["draft", "processing", "authorized"]);

    if (error) {
        throw new Error("Nao foi possivel validar as quantidades ja devolvidas.");
    }

    const returnedQuantityByCode = new Map<string, number>();
    for (const invoice of data || []) {
        if(isOwnRecoveryInvoice(invoice,ownOrigin))continue;
        const details = Array.isArray(invoice?.payload_json?.infNFe?.det)
            ? invoice.payload_json.infNFe.det
            : [];

        for (const detail of details) {
            const code = cleanText(detail?.prod?.cProd);
            const quantity = Number(detail?.prod?.qCom ?? detail?.prod?.qTrib ?? 0);
            if (!code || !Number.isFinite(quantity) || quantity <= 0) continue;
            returnedQuantityByCode.set(code, (returnedQuantityByCode.get(code) || 0) + quantity);
        }
    }

    const originQuantityByCode = new Map<string, number>();
    for (const item of originItems) {
        const code = cleanText(item.codigo);
        const quantity = Number(item.quantidade || 0);
        if (!code || !Number.isFinite(quantity) || quantity <= 0) continue;
        originQuantityByCode.set(code, (originQuantityByCode.get(code) || 0) + quantity);
    }

    for (const item of requestedItems) {
        const code = cleanText(item.codigo);
        const requestedQuantity = Number(item.quantidade || 0);
        const originalQuantity = originQuantityByCode.get(code) || 0;
        const previouslyReturnedQuantity = returnedQuantityByCode.get(code) || 0;

        if (previouslyReturnedQuantity + requestedQuantity > originalQuantity) {
            throw new Error(
                `Quantidade de devolucao indisponivel para o item ${item.descricao || code}. `
                + `Ja devolvida: ${previouslyReturnedQuantity}. Disponivel: ${Math.max(0, originalQuantity - previouslyReturnedQuantity)}.`,
            );
        }
    }
}

async function ensureNoActiveShipmentReturnForOrigin(
    supabase: any,
    organizationId: string,
    storeId: number,
    accessKey: string,
    environment: NFeEnvironment,
    ownOrigin: string|null = null,
) {
    const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id,payload_json")
        .eq("organization_id", organizationId)
        .eq("store_id", storeId)
        .eq("tipo_documento", "NFe")
        .eq("direction", "output")
        .eq("environment", environment)
        .contains("payload_json", { _shipment_origin_key: accessKey })
        .in("status", ["draft", "processing", "authorized"])
        .limit(101);

    if (error) throw new Error("Nao foi possivel validar duplicidade do retorno.");
    if ((data||[]).some((row:any)=>!isOwnRecoveryInvoice(row,ownOrigin))||data?.length>100) throw new Error(`Ja existe uma NF-e de retorno ativa para esta remessa em ${environment === "production" ? "producao" : "homologacao"}.`);
}

async function ensureNoActiveDepositReturnForOrigin(
    supabase: any,
    organizationId: string,
    storeId: number,
    accessKey: string,
    environment: NFeEnvironment,
    ownOrigin: string|null = null,
) {
    const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id,payload_json")
        .eq("organization_id", organizationId)
        .eq("store_id", storeId)
        .eq("tipo_documento", "NFe")
        .eq("direction", "output")
        .eq("environment", environment)
        .contains("payload_json", { _transfer_deposit_origin_key: accessKey })
        .in("status", ["draft", "processing", "authorized"])
        .limit(101);

    if (error) throw new Error("Nao foi possivel validar duplicidade do retorno de deposito.");
    if ((data||[]).some((row:any)=>!isOwnRecoveryInvoice(row,ownOrigin))||data?.length>100) throw new Error(`Ja existe uma NF-e de retorno ativa para esta transferencia em ${environment === "production" ? "producao" : "homologacao"}.`);
}

async function ensureNoActiveDemonstrationReturnForOrigin(
    supabase: any,
    organizationId: string,
    storeId: number,
    accessKey: string,
    environment: NFeEnvironment,
    ownOrigin: string|null = null,
) {
    const { data, error } = await supabase
        .from("fiscal_invoices")
        .select("id,payload_json")
        .eq("organization_id", organizationId)
        .eq("store_id", storeId)
        .eq("tipo_documento", "NFe")
        .eq("direction", "output")
        .eq("environment", environment)
        .contains("payload_json", { _demonstration_origin_key: accessKey })
        .in("status", ["draft", "processing", "authorized"])
        .limit(101);

    if (error) throw new Error("Nao foi possivel validar duplicidade do retorno de demonstracao.");
    if ((data||[]).some((row:any)=>!isOwnRecoveryInvoice(row,ownOrigin))||data?.length>100) throw new Error(`Ja existe uma NF-e de retorno ativa para esta remessa de demonstracao em ${environment === "production" ? "producao" : "homologacao"}.`);
}

async function buildFiscalItems(supabase: any, saleItems: SaleItemRow[], source: string | null) {
    const productIds = saleItems
        .map((item) => item.product_id)
        .filter((id): id is number => typeof id === "number");

    const productMap = new Map<number, any>();

    if (productIds.length > 0) {
        const { data: products, error } = await supabase
            .from("products")
            .select("id, nome, codigo_barras, referencia, ncm, cest, cfop, unidade_medida, origem_mercadoria")
            .in("id", productIds);

        if (error) {
            throw new Error("Nao foi possivel buscar dados fiscais dos produtos.");
        }

        for (const product of products || []) {
            productMap.set(product.id, product);
        }
    }

    return saleItems.map((item, index): FiscalItem => {
        const product = item.product_id ? productMap.get(item.product_id) : null;
        const ncm = cleanDigits(product?.ncm);

        if (!/^\d{8}$/.test(ncm) || ncm === "00000000") {
            throw new Error(`NCM valido e obrigatorio para NF-e. Verifique o item: ${item.descricao || product?.nome || item.id}.`);
        }

        return {
            codigo: cleanText(product?.codigo_barras || product?.referencia || item.product_id || item.id || index + 1),
            descricao: cleanText(item.descricao || product?.nome || `Item ${index + 1}`),
            ncm,
            cest: cleanDigits(product?.cest) || undefined,
            cfop: cleanDigits(product?.cfop) || undefined,
            unidade: normalizeFiscalUnit(product?.unidade_medida),
            quantidade: Number(item.quantidade || 0),
            valor_unitario: fiscalUnit(item, source, index),
            valor_total: money(item.valor_total_item),
            origem: product?.origem_mercadoria ?? 0,
        };
    });
}

function normalizeManualItems(items: FiscalItem[] | undefined) {
    if (!items?.length) {
        throw new Error("Adicione ao menos um item para emitir NF-e.");
    }

    return items.map((item, index): FiscalItem => {
        const ncm = cleanDigits(item.ncm);
        if (!/^\d{8}$/.test(ncm) || ncm === "00000000") {
            throw new Error(`NCM valido e obrigatorio para NF-e. Verifique o item: ${item.descricao || item.codigo || index + 1}.`);
        }

        const quantidade = Number(item.quantidade || 0);
        const valorUnitario = Number(item.valor_unitario);
        const valorTotal = Number(item.valor_total ?? money(quantidade * valorUnitario));

        if (quantidade <= 0 || valorUnitario <= 0 || valorTotal <= 0) {
            throw new Error(`Quantidade e valores precisam ser maiores que zero. Verifique o item: ${item.descricao || item.codigo || index + 1}.`);
        }

        return {
            codigo: cleanText(item.codigo) || String(index + 1),
            descricao: cleanText(item.descricao) || `Item ${index + 1}`,
            ncm,
            cest: cleanDigits(item.cest) || undefined,
            cfop: cleanDigits(item.cfop) || undefined,
            unidade: normalizeFiscalUnit(item.unidade),
            quantidade,
            valor_unitario: valorUnitario,
            valor_total: valorTotal,
            origem: item.origem ?? 0,
            csosn: cleanDigits(item.csosn) || undefined,
            cbenef: cleanText(item.cbenef) || undefined,
            ipi_cst: cleanDigits(item.ipi_cst) || undefined,
            ipi_cenq: cleanDigits(item.ipi_cenq) || undefined,
            ipi_base: money(item.ipi_base),
            ipi_aliquota: money(item.ipi_aliquota),
            ipi_valor: money(item.ipi_valor),
            pis_cst: cleanDigits(item.pis_cst) || "99",
            pis_base: money(item.pis_base),
            pis_aliquota: money(item.pis_aliquota),
            pis_valor: money(item.pis_valor),
            cofins_cst: cleanDigits(item.cofins_cst) || "99",
            cofins_base: money(item.cofins_base),
            cofins_aliquota: money(item.cofins_aliquota),
            cofins_valor: money(item.cofins_valor),
        };
    });
}

export async function emitirNFe(input: NFeSaleInput) {
    const supabase = createAdminClient() as any;
    let invoiceId: number | null = null;
    let pilot:GopPilotContext|null=null;

    try {
        const environment: NFeEnvironment = input.environment === "production" ? "production" : "homologation";
        const ownOrigin=ownRecoveryOrigin(input.recoveryDraftId,isGopRecoveryCandidate(input.storeId,environment));

        if (!(await isStoreModuleEnabledForStore(input.storeId, "fiscal"))) {
            return { success: false, error: "Modulo fiscal desativado para esta loja." };
        }

        const organizationId = await getTenantIdByStore(input.storeId);
        if (!organizationId) {
            throw new Error("Tenant da loja nao encontrado.");
        }

        const operation = input.operation || "sale";
        if (!["sale", "bonus", "return", "shipment", "transfer", "advanced"].includes(operation)) {
            throw new Error("Operacao NF-e ainda nao suportada.");
        }
        const isSaleOperation = operation === "sale";
        const isReturnOperation = operation === "return";
        const isShipmentOperation = operation === "shipment";
        const isTransferOperation = operation === "transfer";
        const isAdvancedOperation = operation === "advanced";
        const referenceKey = cleanDigits(input.referenceKey);
        const shipmentPurpose: NFeShipmentPurpose = input.finalidade_remessa || "Remessa para conserto";
        const isWarrantyShipment = isShipmentOperation && shipmentPurpose === "Remessa em garantia - Índio";
        const isShipmentReturn = isShipmentOperation && shipmentPurpose.startsWith("Retorno");
        const isDemonstrationReturn = isShipmentOperation && shipmentPurpose === "Retorno de demonstracao";
        const isRegularShipmentReturn = isShipmentReturn && !isDemonstrationReturn;
        const transferPurpose: NFeTransferPurpose = input.finalidade_transferencia || "Transferencia entre filiais";
        const isDepositReturn = isTransferOperation && transferPurpose === "Retorno de deposito";
        const advanced = input.advanced || {};

        if (isAdvancedOperation) {
            if (advanced.audit_confirmed !== true) {
                throw new Error("Confirme a revisao da operacao assistida antes de emitir.");
            }
            if (!cleanText(advanced.natureza_operacao)) {
                throw new Error("Informe a natureza da operacao assistida.");
            }
            if (![0, 1].includes(Number(advanced.tipo_nfe))) {
                throw new Error("Tipo da NF-e invalido na operacao assistida.");
            }
            if (![1, 2, 3, 4].includes(Number(advanced.finalidade_nfe))) {
                throw new Error("Finalidade da NF-e invalida na operacao assistida.");
            }
            if (referenceKey && !/^\d{44}$/.test(referenceKey)) {
                throw new Error("A chave da NF-e referenciada deve ter 44 digitos.");
            }
            if (advanced.ind_intermed === 1) {
                if (!/^\d{14}$/.test(cleanDigits(advanced.intermediador?.cnpj)) || !cleanText(advanced.intermediador?.id_cadastro)) {
                    throw new Error("Intermediador exige CNPJ e identificador de cadastro validos.");
                }
            }
            if (Number(advanced.mod_frete ?? 9) === 9 && Number(advanced.valor_frete || 0) > 0) {
                throw new Error("Nao informe valor de frete quando a modalidade for sem transporte.");
            }
            if (Number(advanced.mod_frete ?? 9) !== 9) {
                const transportDoc = cleanDigits(advanced.transportadora?.cpf_cnpj);
                if (![11, 14].includes(transportDoc.length)) {
                    throw new Error("Informe CPF/CNPJ da transportadora.");
                }
            }
        }

        if (input.saleId && isSaleOperation && !isGopRecoveryCandidate(input.storeId,environment)) {
            await ensureNoActiveNFeForSale(supabase, organizationId, input.storeId, input.saleId, environment);
        }
        if (isReturnOperation) {
            if (!/^\d{44}$/.test(referenceKey)) {
                throw new Error("Selecione uma NF-e de entrada importada para emitir a devolucao.");
            }
        }
        if (isWarrantyShipment && !/^\d{44}$/.test(referenceKey)) {
            throw new Error("Selecione uma NF-e de entrada importada para emitir a remessa em garantia.");
        }
        if (isRegularShipmentReturn) {
            if (!/^\d{44}$/.test(referenceKey)) {
                throw new Error("Selecione uma NF-e de remessa autorizada para emitir o retorno.");
            }
            await ensureNoActiveShipmentReturnForOrigin(supabase, organizationId, input.storeId, referenceKey, environment, ownOrigin);
        }
        if (isDemonstrationReturn) {
            if (!/^\d{44}$/.test(referenceKey)) {
                throw new Error("Selecione uma NF-e de remessa para demonstracao importada.");
            }
            await ensureNoActiveDemonstrationReturnForOrigin(supabase, organizationId, input.storeId, referenceKey, environment, ownOrigin);
        }
        if (isDepositReturn) {
            if (!/^\d{44}$/.test(referenceKey)) {
                throw new Error("Selecione uma NF-e de transferencia para deposito autorizada.");
            }
            await ensureNoActiveDepositReturnForOrigin(supabase, organizationId, input.storeId, referenceKey, environment, ownOrigin);
        }

        const { data: store } = await supabase
            .from("stores")
            .select("*")
            .eq("id", input.storeId)
            .single();

        if (!store) throw new Error("Loja nao encontrada.");

        const hydratedStore = await hydrateStoreFiscalDataFromNuvemLocal(supabase, input.storeId, store, environment);
        assertStoreReadyForNFe(hydratedStore);
        if (isAdvancedOperation && Number(hydratedStore.regime_tributario || 1) !== 1) {
            throw new Error("A operacao assistida esta liberada apenas para CRT 1 enquanto o motor usar CSOSN.");
        }

        let sale: any | null = null;
        let customer: any = input.cliente
            ? { nome: input.cliente.nome, cpf_cnpj: input.cliente.cpf_cnpj }
            : null;
        let fiscalItems: FiscalItem[];
        let returnOriginItems: Array<Pick<FiscalItem, "codigo" | "quantidade">> = [];
        let salePayments: any[] = input.pagamentos || [];

        if (isDemonstrationReturn) {
            const originResult = await getImportedDemonstrationOriginAction({
                storeId: input.storeId,
                accessKey: referenceKey,
            });
            if (!originResult.success || !originResult.participant || !originResult.items) {
                throw new Error(originResult.error || "Nao foi possivel carregar a remessa de demonstracao.");
            }

            customer = {
                full_name: originResult.participant.nome,
                cpf: originResult.participant.cpf_cnpj,
                email: originResult.participant.email,
                rua: originResult.participant.logradouro,
                numero: originResult.participant.numero,
                complemento: "",
                bairro: originResult.participant.bairro,
                cidade: originResult.participant.cidade,
                uf: originResult.participant.uf,
                cep: originResult.participant.cep,
                codigo_municipio_ibge: originResult.participant.codigo_municipio,
                inscricao_estadual: originResult.participant.inscricao_estadual,
                ind_ie_dest: Number(originResult.participant.ind_ie_dest || 9),
            };

            if (!input.itens?.length) {
                throw new Error("Selecione ao menos um item da remessa de demonstracao para retornar.");
            }

            const requestedByCode = new Map(input.itens.map((item) => [cleanText(item.codigo), item]));
            fiscalItems = originResult.items
                .filter((originItem) => requestedByCode.has(cleanText(originItem.codigo)))
                .map((originItem): FiscalItem => {
                    const requested = requestedByCode.get(cleanText(originItem.codigo))!;
                    const quantity = Number(requested.quantidade || 0);
                    const originalQuantity = Number(originItem.quantidade || 0);
                    const ncm = cleanDigits(originItem.ncm);

                    if (quantity <= 0 || quantity > originalQuantity) {
                        throw new Error(`Quantidade de retorno invalida para o item ${originItem.descricao}. Maximo: ${originalQuantity}.`);
                    }
                    if (!/^\d{8}$/.test(ncm) || ncm === "00000000") {
                        throw new Error(`NCM invalido na remessa de demonstracao para o item ${originItem.descricao}.`);
                    }

                    return {
                        codigo: cleanText(originItem.codigo),
                        descricao: cleanText(originItem.descricao),
                        ncm,
                        cest: cleanDigits(originItem.cest) || undefined,
                        unidade: normalizeFiscalUnit(originItem.unidade),
                        quantidade: quantity,
                        valor_unitario: money(originItem.valor_unitario),
                        valor_total: money(quantity * Number(originItem.valor_unitario || 0)),
                        origem: Number(originItem.origem || 0),
                    };
                });

            if (fiscalItems.length !== input.itens.length) {
                throw new Error("Um ou mais itens selecionados nao pertencem a remessa de demonstracao.");
            }
            salePayments = [];
        } else if (isDepositReturn) {
            const originResult = await getAuthorizedDepositTransferOriginAction({
                storeId: input.storeId,
                accessKey: referenceKey,
            });
            if (!originResult.success || !originResult.participant || !originResult.items) {
                throw new Error(originResult.error || "Nao foi possivel carregar a transferencia de origem.");
            }

            customer = {
                full_name: originResult.participant.nome,
                cpf: originResult.participant.cpf_cnpj,
                email: originResult.participant.email,
                rua: originResult.participant.logradouro,
                numero: originResult.participant.numero,
                complemento: "",
                bairro: originResult.participant.bairro,
                cidade: originResult.participant.cidade,
                uf: originResult.participant.uf,
                cep: originResult.participant.cep,
                codigo_municipio_ibge: originResult.participant.codigo_municipio,
                inscricao_estadual: originResult.participant.inscricao_estadual,
                ind_ie_dest: Number(originResult.participant.ind_ie_dest || 9),
            };

            if (!input.itens?.length) {
                throw new Error("Selecione ao menos um item da transferencia para retornar.");
            }

            const requestedByCode = new Map(input.itens.map((item) => [cleanText(item.codigo), item]));
            fiscalItems = originResult.items
                .filter((originItem) => requestedByCode.has(cleanText(originItem.codigo)))
                .map((originItem): FiscalItem => {
                    const requested = requestedByCode.get(cleanText(originItem.codigo))!;
                    const quantity = Number(requested.quantidade || 0);
                    const originalQuantity = Number(originItem.quantidade || 0);
                    const ncm = cleanDigits(originItem.ncm);

                    if (quantity <= 0 || quantity > originalQuantity) {
                        throw new Error(`Quantidade de retorno invalida para o item ${originItem.descricao}. Maximo: ${originalQuantity}.`);
                    }
                    if (!/^\d{8}$/.test(ncm) || ncm === "00000000") {
                        throw new Error(`NCM invalido na transferencia de origem para o item ${originItem.descricao}.`);
                    }

                    return {
                        codigo: cleanText(originItem.codigo),
                        descricao: cleanText(originItem.descricao),
                        ncm,
                        cest: cleanDigits(originItem.cest) || undefined,
                        unidade: normalizeFiscalUnit(originItem.unidade),
                        quantidade: quantity,
                        valor_unitario: money(originItem.valor_unitario),
                        valor_total: money(quantity * Number(originItem.valor_unitario || 0)),
                        origem: Number(originItem.origem || 0),
                    };
                });

            if (fiscalItems.length !== input.itens.length) {
                throw new Error("Um ou mais itens selecionados nao pertencem a transferencia de origem.");
            }
            salePayments = [];
        } else if (isTransferOperation && transferPurpose === "Transferencia entre filiais") {
            if (!input.destinationStoreId) {
                throw new Error("Selecione a filial de destino.");
            }
            const destinationResult = await getTenantTransferStoreAction({
                storeId: input.storeId,
                destinationStoreId: input.destinationStoreId,
            });
            if (!destinationResult.success || !destinationResult.participant) {
                throw new Error(destinationResult.error || "Nao foi possivel carregar a filial de destino.");
            }

            customer = {
                full_name: destinationResult.participant.nome,
                cpf: destinationResult.participant.cpf_cnpj,
                email: destinationResult.participant.email,
                rua: destinationResult.participant.logradouro,
                numero: destinationResult.participant.numero,
                complemento: destinationResult.participant.complemento,
                bairro: destinationResult.participant.bairro,
                cidade: destinationResult.participant.cidade,
                uf: destinationResult.participant.uf,
                cep: destinationResult.participant.cep,
                codigo_municipio_ibge: destinationResult.participant.codigo_municipio,
                inscricao_estadual: destinationResult.participant.inscricao_estadual,
                ind_ie_dest: Number(destinationResult.participant.ind_ie_dest || 9),
            };
            fiscalItems = normalizeManualItems(input.itens);
            salePayments = [];
        } else if (isRegularShipmentReturn) {
            const kind = shipmentPurpose === "Retorno de garantia" ? "garantia" : "conserto";
            const originResult = await getAuthorizedShipmentOriginAction({
                storeId: input.storeId,
                accessKey: referenceKey,
                kind,
                environment,
            });
            if (!originResult.success || !originResult.participant || !originResult.items) {
                throw new Error(originResult.error || "Nao foi possivel carregar a remessa de origem.");
            }

            customer = {
                full_name: originResult.participant.nome,
                cpf: originResult.participant.cpf_cnpj,
                email: originResult.participant.email,
                rua: originResult.participant.logradouro,
                numero: originResult.participant.numero,
                complemento: originResult.participant.complemento,
                bairro: originResult.participant.bairro,
                cidade: originResult.participant.cidade,
                uf: originResult.participant.uf,
                cep: originResult.participant.cep,
                codigo_municipio_ibge: originResult.participant.codigo_municipio,
                inscricao_estadual: originResult.participant.inscricao_estadual,
                ind_ie_dest: Number(originResult.participant.ind_ie_dest || 9),
            };

            if (!input.itens?.length) {
                throw new Error("Selecione ao menos um item da remessa para retornar.");
            }

            const requestedByCode = new Map(input.itens.map((item) => [cleanText(item.codigo), item]));
            fiscalItems = originResult.items
                .filter((originItem) => requestedByCode.has(cleanText(originItem.codigo)))
                .map((originItem): FiscalItem => {
                    const requested = requestedByCode.get(cleanText(originItem.codigo))!;
                    const quantity = Number(requested.quantidade || 0);
                    const originalQuantity = Number(originItem.quantidade || 0);
                    const ncm = cleanDigits(originItem.ncm);

                    if (quantity <= 0 || quantity > originalQuantity) {
                        throw new Error(`Quantidade de retorno invalida para o item ${originItem.descricao}. Maximo: ${originalQuantity}.`);
                    }
                    if (!/^\d{8}$/.test(ncm) || ncm === "00000000") {
                        throw new Error(`NCM invalido na remessa de origem para o item ${originItem.descricao}.`);
                    }

                    return {
                        codigo: cleanText(originItem.codigo),
                        descricao: cleanText(originItem.descricao),
                        ncm,
                        cest: cleanDigits(originItem.cest) || undefined,
                        unidade: normalizeFiscalUnit(originItem.unidade),
                        quantidade: quantity,
                        valor_unitario: money(originItem.valor_unitario),
                        valor_total: money(quantity * Number(originItem.valor_unitario || 0)),
                        origem: Number(originItem.origem || 0),
                    };
                });

            if (fiscalItems.length !== input.itens.length) {
                throw new Error("Um ou mais itens selecionados nao pertencem a remessa de origem.");
            }
            salePayments = [];
        } else if (isWarrantyShipment) {
            const originResult = await getImportedNFeOriginAction({
                storeId: input.storeId,
                accessKey: referenceKey,
            });
            if (!originResult.success || !originResult.participant || !originResult.items) {
                throw new Error(originResult.error || "Nao foi possivel carregar a NF-e de entrada para garantia.");
            }

            customer = {
                full_name: originResult.participant.nome,
                cpf: originResult.participant.cpf_cnpj,
                email: originResult.participant.email,
                rua: originResult.participant.logradouro,
                numero: originResult.participant.numero,
                bairro: originResult.participant.bairro,
                cidade: originResult.participant.cidade,
                uf: originResult.participant.uf,
                cep: originResult.participant.cep,
                codigo_municipio_ibge: originResult.participant.codigo_municipio,
                inscricao_estadual: originResult.participant.inscricao_estadual,
                ind_ie_dest: Number(originResult.participant.ind_ie_dest || 9),
            };

            if (!input.itens?.length) {
                throw new Error("Selecione ao menos um item da NF-e de entrada para remessa em garantia.");
            }

            const requestedByCode = new Map(input.itens.map((item) => [cleanText(item.codigo), item]));
            fiscalItems = originResult.items
                .filter((originItem) => requestedByCode.has(cleanText(originItem.codigo)))
                .map((originItem): FiscalItem => {
                    const requested = requestedByCode.get(cleanText(originItem.codigo))!;
                    const quantity = Number(requested.quantidade || 0);
                    const originalQuantity = Number(originItem.quantidade || 0);
                    const quantityFactor = originalQuantity > 0 ? quantity / originalQuantity : 1;
                    const ncm = cleanDigits(originItem.ncm);

                    if (quantity <= 0 || quantity > originalQuantity) {
                        throw new Error(`Quantidade de remessa em garantia invalida para o item ${originItem.descricao}. Maximo: ${originalQuantity}.`);
                    }
                    if (!/^\d{8}$/.test(ncm) || ncm === "00000000") {
                        throw new Error(`NCM invalido na NF-e de entrada para o item ${originItem.descricao}.`);
                    }

                    return {
                        codigo: cleanText(originItem.codigo),
                        descricao: cleanText(originItem.descricao),
                        ncm,
                        cest: cleanDigits(originItem.cest) || undefined,
                        unidade: normalizeFiscalUnit(originItem.unidade),
                        quantidade: quantity,
                        valor_unitario: money(originItem.valor_unitario),
                        valor_total: money(quantity * Number(originItem.valor_unitario || 0)),
                        origem: Number(originItem.origem || 0),
                        icms_base: money(Number(originItem.icms_base || 0) * quantityFactor),
                        icms_aliquota: Number(originItem.icms_aliquota || 0),
                        icms_valor: money(Number(originItem.icms_valor || 0) * quantityFactor),
                        icms_mod_bc: Number(originItem.icms_mod_bc ?? 3),
                    };
                });

            if (fiscalItems.length !== input.itens.length) {
                throw new Error("Um ou mais itens selecionados nao pertencem a NF-e de entrada.");
            }
            salePayments = [];
        } else if (isReturnOperation) {
            const originResult = await getImportedNFeOriginAction({
                storeId: input.storeId,
                accessKey: referenceKey,
            });
            if (!originResult.success || !originResult.participant || !originResult.items) {
                throw new Error(originResult.error || "Nao foi possivel carregar a NF-e de origem.");
            }

            customer = {
                full_name: originResult.participant.nome,
                cpf: originResult.participant.cpf_cnpj,
                email: originResult.participant.email,
                rua: originResult.participant.logradouro,
                numero: originResult.participant.numero,
                bairro: originResult.participant.bairro,
                cidade: originResult.participant.cidade,
                uf: originResult.participant.uf,
                cep: originResult.participant.cep,
                codigo_municipio_ibge: originResult.participant.codigo_municipio,
                inscricao_estadual: originResult.participant.inscricao_estadual,
                ind_ie_dest: Number(originResult.participant.ind_ie_dest || 9),
            };

            if (!input.itens?.length) {
                throw new Error("Selecione ao menos um item da NF-e de origem para devolver.");
            }

            const requestedByCode = new Map(input.itens.map((item) => [cleanText(item.codigo), item]));
            fiscalItems = originResult.items
                .filter((originItem) => requestedByCode.has(cleanText(originItem.codigo)))
                .map((originItem): FiscalItem => {
                    const requested = requestedByCode.get(cleanText(originItem.codigo))!;
                    const quantity = Number(requested.quantidade || 0);
                    const originalQuantity = Number(originItem.quantidade || 0);
                    const quantityFactor = originalQuantity > 0 ? quantity / originalQuantity : 1;
                    const ncm = cleanDigits(originItem.ncm);
                    if (quantity <= 0 || quantity > originalQuantity) {
                        throw new Error(`Quantidade de devolucao invalida para o item ${originItem.descricao}. Maximo: ${originalQuantity}.`);
                    }
                    if (!/^\d{8}$/.test(ncm) || ncm === "00000000") {
                        throw new Error(`NCM invalido na NF-e de origem para o item ${originItem.descricao}.`);
                    }

                    return {
                        codigo: cleanText(originItem.codigo),
                        descricao: cleanText(originItem.descricao),
                        ncm,
                        cest: cleanDigits(originItem.cest) || undefined,
                        unidade: normalizeFiscalUnit(originItem.unidade),
                        quantidade: quantity,
                        valor_unitario: money(originItem.valor_unitario),
                        valor_total: money(quantity * Number(originItem.valor_unitario || 0)),
                        origem: Number(originItem.origem || 0),
                        icms_base: money(Number(originItem.icms_base || 0) * quantityFactor),
                        icms_aliquota: Number(originItem.icms_aliquota || 0),
                        icms_valor: money(Number(originItem.icms_valor || 0) * quantityFactor),
                        icms_mod_bc: Number(originItem.icms_mod_bc ?? 3),
                    };
                });

            if (fiscalItems.length !== input.itens.length) {
                throw new Error("Um ou mais itens selecionados nao pertencem a NF-e de origem.");
            }
            returnOriginItems = originResult.items;
            salePayments = [];
        } else if (input.saleId && isSaleOperation) {
            const { data: saleData, error: saleError } = await supabase
                .from("vendas")
                .select("*, customers (*), venda_itens (*), pagamentos (*)")
                .eq("id", input.saleId)
                .eq("store_id", input.storeId)
                .single();

            if (saleError || !saleData) throw new Error("Venda nao encontrada.");
            if (saleData.status !== "Fechada") throw new Error("A NF-e so pode ser emitida para venda fechada.");

            sale = saleData;
            customer = Array.isArray(sale.customers) ? sale.customers[0] : sale.customers;

            const saleItems = (sale.venda_itens || []) as SaleItemRow[];
            if (saleItems.length === 0) {
                throw new Error("A venda nao possui itens para emitir NF-e.");
            }

            fiscalItems = await buildFiscalItems(supabase, saleItems, sale.import_source_system);
            salePayments = sale.pagamentos || [];
        } else {
            fiscalItems = normalizeManualItems(input.itens);
        }

        if (isReturnOperation) {
            await ensureReturnQuantitiesAreAvailable(
                supabase,
                organizationId,
                input.storeId,
                referenceKey,
                environment,
                returnOriginItems,
                fiscalItems,
                ownOrigin,
            );
        }

        if (isAdvancedOperation) {
            fiscalItems.forEach((item) => {
                const cfop = cleanDigits(item.cfop);
                if (!/^\d{4}$/.test(cfop)) {
                    throw new Error(`CFOP invalido no item ${item.descricao}.`);
                }
                const isEntryCfop = ["1", "2", "3"].includes(cfop[0]);
                const isOutputCfop = ["5", "6", "7"].includes(cfop[0]);
                if (Number(advanced.tipo_nfe) === 0 && !isEntryCfop) {
                    throw new Error(`CFOP ${cfop} nao corresponde a NF-e de entrada.`);
                }
                if (Number(advanced.tipo_nfe) === 1 && !isOutputCfop) {
                    throw new Error(`CFOP ${cfop} nao corresponde a NF-e de saida.`);
                }
            });
            if (Number(advanced.tipo_nfe) === 1 && Number(advanced.ind_pres ?? 9) === 0) {
                throw new Error("NF-e de saida nao pode usar indPres 0 sem revisao do preenchimento.");
            }
        }

        const dest = buildDest(customer, isReturnOperation || isShipmentReturn || isDepositReturn || (isTransferOperation && transferPurpose === "Transferencia entre filiais") ? undefined : input.cliente);
        if (isTransferOperation && (!dest.CNPJ || dest.indIEDest !== 1 || !dest.IE)) {
            throw new Error("Transferencias exigem destinatario pessoa juridica com CNPJ e Inscricao Estadual.");
        }
        const emitUF = cleanText(hydratedStore.state).toUpperCase();
        const destUF = cleanText(dest.enderDest.UF).toUpperCase();
        const sameState = !destUF || destUF === emitUF;
        const bonusPurpose: NFeBonusPurpose = input.finalidade_bonus || "Bonificacao";
        const template = isSaleOperation
            ? {
                natOp: "VENDA DE MERCADORIA",
                cfop: sameState ? "5102" : "6102",
                csosn: "102" as const,
                indPres: 1,
                finNFe: 1,
                indFinal: 1,
                detPag: null,
                infCpl: "NF-e de venda emitida pelo MB Optical.",
            }
            : isReturnOperation
                ? {
                    natOp: "DEVOLUCAO DE MERCADORIA",
                    cfop: sameState ? "5202" : "6202",
                    csosn: "102" as const,
                    indPres: 9,
                    finNFe: 4,
                    indFinal: 0,
                    detPag: [{ tPag: "90", vPag: 0 }],
                    infCpl: "DEVOLUCAO DE COMPRA REFERENTE A NF-E DE ORIGEM INFORMADA.",
                }
                : isShipmentOperation
                    ? {
                        natOp: shipmentPurpose === "Remessa em garantia - Índio"
                            ? "REMESSA EM GARANTIA"
                            : shipmentPurpose === "Retorno de garantia"
                                ? "RETORNO DE GARANTIA"
                                : shipmentPurpose === "Remessa para demonstracao"
                                    ? "REMESSA PARA DEMONSTRACAO"
                                    : shipmentPurpose === "Retorno de demonstracao"
                                        ? "RETORNO DE DEMONSTRACAO"
                                : shipmentPurpose === "Retorno de conserto"
                                    ? "RETORNO DE CONSERTO"
                                    : "REMESSA PARA CONSERTO",
                        cfop: sameState
                            ? isDemonstrationReturn ? "5913" : shipmentPurpose === "Remessa para demonstracao" ? "5912" : isShipmentReturn ? "5916" : shipmentPurpose === "Remessa em garantia - Índio" ? "5949" : "5915"
                            : isDemonstrationReturn ? "6913" : shipmentPurpose === "Remessa para demonstracao" ? "6912" : isShipmentReturn ? "6916" : shipmentPurpose === "Remessa em garantia - Índio" ? "6949" : "6915",
                        csosn: "400" as const,
                        indPres: 9,
                        finNFe: 1,
                        indFinal: dest.indIEDest === 9 ? 1 : 0,
                        detPag: [{ tPag: "90", vPag: 0 }],
                        infCpl: shipmentPurpose === "Remessa em garantia - Índio"
                            ? "REMESSA DE MERCADORIA/BEM EM GARANTIA. SEM INCIDENCIA DE COBRANCA."
                            : shipmentPurpose === "Retorno de garantia"
                                ? "RETORNO DE MERCADORIA/BEM REMETIDO EM GARANTIA. SEM INCIDENCIA DE COBRANCA."
                                : shipmentPurpose === "Remessa para demonstracao"
                                    ? "MERCADORIA REMETIDA PARA DEMONSTRACAO. SEM INCIDENCIA DE COBRANCA."
                                    : shipmentPurpose === "Retorno de demonstracao"
                                        ? "RETORNO DE MERCADORIA RECEBIDA PARA DEMONSTRACAO. NF-E DE ORIGEM REFERENCIADA."
                                : shipmentPurpose === "Retorno de conserto"
                                    ? "RETORNO DE MERCADORIA/BEM RECEBIDO PARA CONSERTO OU REPARO. SEM INCIDENCIA DE COBRANCA."
                            : "REMESSA DE MERCADORIA/BEM PARA CONSERTO OU REPARO. SEM INCIDENCIA DE COBRANCA.",
                    }
                : isTransferOperation
                    ? {
                        natOp: transferPurpose === "Transferencia entre filiais"
                            ? "TRANSFERENCIA ENTRE FILIAIS"
                            : transferPurpose === "Transferencia para deposito"
                                ? "TRANSFERENCIA PARA DEPOSITO"
                                : "RETORNO DE DEPOSITO",
                        cfop: sameState
                            ? isDepositReturn ? "5906" : transferPurpose === "Transferencia para deposito" ? "5905" : "5152"
                            : isDepositReturn ? "6906" : transferPurpose === "Transferencia para deposito" ? "6905" : "6152",
                        csosn: "400" as const,
                        indPres: 9,
                        finNFe: 1,
                        indFinal: 0,
                        detPag: [{ tPag: "90", vPag: 0 }],
                        infCpl: transferPurpose === "Transferencia entre filiais"
                            ? "TRANSFERENCIA DE MERCADORIA ENTRE FILIAIS. SEM INCIDENCIA DE COBRANCA."
                            : transferPurpose === "Transferencia para deposito"
                                ? "TRANSFERENCIA DE MERCADORIA PARA DEPOSITO. SEM INCIDENCIA DE COBRANCA."
                                : "RETORNO DE MERCADORIA RECEBIDA EM DEPOSITO. SEM INCIDENCIA DE COBRANCA.",
                    }
                    : isAdvancedOperation
                        ? {
                            natOp: cleanText(advanced.natureza_operacao).toUpperCase(),
                            cfop: "",
                            csosn: "102" as const,
                            indPres: Number(advanced.ind_pres ?? 9),
                            finNFe: Number(advanced.finalidade_nfe ?? 1),
                            indFinal: Number(advanced.ind_final ?? 1),
                            detPag: null,
                            infCpl: cleanText(advanced.inf_cpl) || cleanText(advanced.natureza_operacao).toUpperCase(),
                        }
                        : {
                natOp: bonusPurpose === "Bonificacao"
                    ? "BONIFICACAO"
                    : bonusPurpose === "Brinde"
                        ? "REMESSA DE BRINDE"
                        : "DOACAO",
                cfop: sameState ? "5910" : "6910",
                csosn: "400" as const,
                indPres: 9,
                finNFe: 1,
                indFinal: 1,
                detPag: [{ tPag: "90", vPag: 0 }],
                infCpl: bonusPurpose === "Bonificacao"
                    ? "SAIDA EM BONIFICACAO SEM COBRANCA."
                    : bonusPurpose === "Brinde"
                        ? "SAIDA DE BRINDE SEM COBRANCA."
                        : "SAIDA EM DOACAO SEM COBRANCA.",
                };
        // Uma diferença não comprovada de importação não pode virar desconto ou despesa automática.
        if (sale?.import_source_system || sale?.is_historical_import) {
            validateFiscalLines(fiscalItems, sale.valor_final ?? NaN);
            if (input.valor_total != null && money(input.valor_total) !== sale.valor_final) {
                throw new Error("O total da NF-e não confere com a venda importada.");
            }
        } else {
            validateFiscalLines(fiscalItems);
        }
        const serie = Number(hydratedStore.nfe_serie || 1);
        if(isGopRecoveryCandidate(input.storeId,environment)) {
            pilot=await reserveGopPilot({organizationId,storeId:input.storeId,cnpj:cleanDigits(hydratedStore.cnpj),model:'NFe',series:serie,
                workOrderId:isSaleOperation?input.saleId??null:null,kind:isSaleOperation?'sale':'operation',draftId:input.recoveryDraftId});
            invoiceId=pilot.attempt.invoiceId;
            if(pilot.attempt.postStartedAt&&pilot.attempt.state!=='blocked_local') return pilotActionResult(await pilot.client.consult(pilot.attempt));
        }
        const nextNumber = pilot?.attempt.number ?? await getNextNFeNumber(supabase, organizationId, input.storeId, serie, environment);
        const issuedAt = getSaoPauloIssuedAt();
        const cUF = Number(cleanDigits(hydratedStore.codigo_municipio_ibge).slice(0, 2));
        const cNF = generateNFeRandomCode(input.storeId, serie, nextNumber);
        const accessKey = buildNFeAccessKey({
            cUF,
            issuedAt,
            cnpj: cleanDigits(hydratedStore.cnpj),
            serie,
            numero: nextNumber,
            tpEmis: 1,
            cNF,
        });
        const cDV = Number(accessKey.slice(-1));
        const valorProdutos = money(fiscalItems.reduce((sum, item) => sum + item.valor_total, 0));
        const valorTotal = isAdvancedOperation
            ? money(
                valorProdutos
                + Number(advanced.valor_frete || 0)
                + Number(advanced.valor_seguro || 0)
                + Number(advanced.valor_outras_despesas || 0)
                + fiscalItems.reduce((sum, item) => sum + Number(item.ipi_valor || 0), 0)
                - Number(advanced.valor_desconto || 0)
            )
            : isReturnOperation || isShipmentReturn || isDepositReturn
            ? valorProdutos
            : money(input.valor_total || sale?.valor_final || valorProdutos);
        if (valorTotal <= 0) {
            throw new Error("O valor total da NF-e precisa ser maior que zero.");
        }
        if (isAdvancedOperation && Number(advanced.valor_desconto || 0) > valorProdutos) {
            throw new Error("O desconto nao pode ser maior que o total dos produtos.");
        }
        const descontoTotal = isAdvancedOperation
            ? money(advanced.valor_desconto)
            : valorProdutos > valorTotal ? money(valorProdutos - valorTotal) : 0;
        const outrasDespesasTotal = isAdvancedOperation
            ? money(advanced.valor_outras_despesas)
            : valorTotal > valorProdutos ? money(valorTotal - valorProdutos) : 0;
        const descontosPorItem = distributeTotalAdjustment(descontoTotal, fiscalItems, valorProdutos);
        const outrasPorItem = distributeTotalAdjustment(outrasDespesasTotal, fiscalItems, valorProdutos);
        const fretesPorItem = distributeTotalAdjustment(
            isAdvancedOperation ? Number(advanced.valor_frete || 0) : 0,
            fiscalItems,
            valorProdutos,
        );
        const segurosPorItem = distributeTotalAdjustment(
            isAdvancedOperation ? Number(advanced.valor_seguro || 0) : 0,
            fiscalItems,
            valorProdutos,
        );
        const detPag = isAdvancedOperation
            ? [{
                tPag: cleanText(advanced.meio_pagamento) || "90",
                vPag: cleanText(advanced.meio_pagamento) === "90" ? 0 : valorTotal,
            }]
            : template.detPag || buildPayments(salePayments, valorTotal);
        const isProduction = environment === "production";
        const advancedReference = isAdvancedOperation && referenceKey ? { NFref: [{ refNFe: referenceKey }] } : {};
        const transportDoc = cleanDigits(advanced.transportadora?.cpf_cnpj);
        const advancedTransport = {
            modFrete: Number(advanced.mod_frete ?? 9),
            ...(Number(advanced.mod_frete ?? 9) !== 9 ? {
                transporta: {
                    ...(transportDoc.length === 14 ? { CNPJ: transportDoc } : {}),
                    ...(transportDoc.length === 11 ? { CPF: transportDoc } : {}),
                    xNome: cleanText(advanced.transportadora?.nome) || undefined,
                },
                ...(Number(advanced.transportadora?.volumes || 0) > 0 ? {
                    vol: [{ qVol: Number(advanced.transportadora?.volumes) }],
                } : {}),
            } : {}),
        };
        const intermediary = isAdvancedOperation && advanced.ind_intermed === 1
            ? {
                CNPJ: cleanDigits(advanced.intermediador?.cnpj),
                idCadIntTran: cleanText(advanced.intermediador?.id_cadastro),
            }
            : undefined;
        const rtcContexts = fiscalItems.map((item): RtcMvpContext => {
            const cfop = isAdvancedOperation ? cleanDigits(item.cfop) : template.cfop;
            return {
                model: 55,
                finality: Number(template.finNFe) as 1 | 2 | 3 | 4,
                cfop,
                sameState,
            };
        });
        const rtcTotalContext = rtcContexts.find((context) => shouldSendRtcMvpGroup(environment, context));
        const rtcBasesPorItem = fiscalItems.map((item, index) => money(
            item.valor_total
            + (fretesPorItem[index] || 0)
            + (segurosPorItem[index] || 0)
            + (outrasPorItem[index] || 0)
            - (descontosPorItem[index] || 0)
        ));
        const rtcTotalBase = money(rtcBasesPorItem.reduce((sum, value) => sum + value, 0));

        const nfePayload = {
            ambiente: isProduction ? "producao" : "homologacao",
            infNFe: {
                versao: "4.00",
                ide: {
                    cUF,
                    cNF,
                    natOp: template.natOp,
                    mod: 55,
                    serie,
                    nNF: nextNumber,
                    dhEmi: issuedAt,
                    tpNF: isAdvancedOperation ? Number(advanced.tipo_nfe ?? 1) : 1,
                    idDest: sameState ? 1 : 2,
                    cMunFG: Number(cleanDigits(hydratedStore.codigo_municipio_ibge)),
                    ...(rtcTotalContext ? { cMunFGIBS: Number(cleanDigits(hydratedStore.codigo_municipio_ibge)) } : {}),
                    tpImp: 1,
                    tpEmis: 1,
                    cDV,
                    tpAmb: isProduction ? 1 : 2,
                    finNFe: template.finNFe,
                    indFinal: template.indFinal,
                    indPres: template.indPres,
                    indIntermed: isAdvancedOperation ? Number(advanced.ind_intermed ?? 0) : 0,
                    procEmi: 0,
                    verProc: "MB Optical 1.0",
                    ...(isReturnOperation || isWarrantyShipment || isShipmentReturn || isDepositReturn ? { NFref: [{ refNFe: referenceKey }] } : {}),
                    ...advancedReference,
                },
                emit: {
                    CNPJ: cleanDigits(hydratedStore.cnpj),
                    xNome: cleanText(hydratedStore.razao_social || hydratedStore.name),
                    xFant: cleanText(hydratedStore.name),
                    enderEmit: {
                        xLgr: cleanText(hydratedStore.street),
                        nro: cleanText(hydratedStore.number),
                        xBairro: cleanText(hydratedStore.neighborhood),
                        cMun: Number(cleanDigits(hydratedStore.codigo_municipio_ibge)),
                        xMun: cleanText(hydratedStore.city),
                        UF: cleanText(hydratedStore.state).toUpperCase(),
                        CEP: cleanDigits(hydratedStore.cep),
                        cPais: "1058",
                        xPais: "BRASIL",
                    },
                    IE: cleanDigits(hydratedStore.inscricao_estadual),
                    CRT: Number(hydratedStore.regime_tributario || "1"),
                },
                dest,
                det: fiscalItems.map((item, index) => ({
                    nItem: index + 1,
                    prod: {
                        cProd: item.codigo,
                        cEAN: "SEM GTIN",
                        xProd: item.descricao,
                        NCM: item.ncm,
                        CFOP: isAdvancedOperation ? cleanDigits(item.cfop) : template.cfop,
                        ...(item.cest ? { CEST: item.cest } : {}),
                        ...(isAdvancedOperation && item.cbenef ? { cBenef: item.cbenef } : {}),
                        uCom: item.unidade,
                        qCom: item.quantidade,
                        vUnCom: item.valor_unitario,
                        vProd: item.valor_total,
                        ...(fretesPorItem[index] > 0 ? { vFrete: fretesPorItem[index] } : {}),
                        ...(segurosPorItem[index] > 0 ? { vSeg: segurosPorItem[index] } : {}),
                        ...(descontosPorItem[index] > 0 ? { vDesc: descontosPorItem[index] } : {}),
                        ...(outrasPorItem[index] > 0 ? { vOutro: outrasPorItem[index] } : {}),
                        cEANTrib: "SEM GTIN",
                        uTrib: item.unidade,
                        qTrib: item.quantidade,
                        vUnTrib: item.valor_unitario,
                        indTot: 1,
                    },
                    imposto: {
                        ...(isAdvancedOperation
                            ? buildAdvancedItemTax(item)
                            : isReturnOperation
                            ? buildReturnItemTax(item)
                            : isWarrantyShipment
                            ? buildWarrantyShipmentItemTax(item)
                            : buildItemTax(item, template.csosn)),
                        ...buildRtcMvpItemImposto(environment, rtcContexts[index], rtcBasesPorItem[index]),
                    },
                })),
                total: {
                    ICMSTot: {
                        vBC: isReturnOperation || isWarrantyShipment
                            ? money(fiscalItems.reduce((sum, item) => sum + (Number(item.icms_valor || 0) > 0 ? Number(item.icms_base || item.valor_total) : 0), 0))
                            : 0,
                        vICMS: isReturnOperation || isWarrantyShipment
                            ? moneyText(fiscalItems.reduce((sum, item) => sum + Number(item.icms_valor || 0), 0))
                            : 0,
                        vICMSDeson: 0,
                        vFCP: 0,
                        vBCST: 0,
                        vST: 0,
                        vFCPST: 0,
                        vFCPSTRet: 0,
                        vProd: valorProdutos,
                        vFrete: isAdvancedOperation ? money(advanced.valor_frete) : 0,
                        vSeg: isAdvancedOperation ? money(advanced.valor_seguro) : 0,
                        vDesc: descontoTotal,
                        vII: 0,
                        vIPI: isAdvancedOperation
                            ? money(fiscalItems.reduce((sum, item) => sum + Number(item.ipi_valor || 0), 0))
                            : 0,
                        vIPIDevol: 0,
                        vPIS: isAdvancedOperation
                            ? money(fiscalItems.reduce((sum, item) => sum + Number(item.pis_valor || 0), 0))
                            : 0,
                        vCOFINS: isAdvancedOperation
                            ? money(fiscalItems.reduce((sum, item) => sum + Number(item.cofins_valor || 0), 0))
                            : 0,
                        vOutro: outrasDespesasTotal,
                        vNF: valorTotal,
                    },
                    ...(rtcTotalContext ? buildRtcMvpTotal(environment, rtcTotalContext, rtcTotalBase) : {}),
                },
                transp: isAdvancedOperation ? advancedTransport : { modFrete: 9 },
                pag: { detPag },
                infAdic: {
                    infCpl: isProduction
                        ? template.infCpl
                        : `${template.infCpl} EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL.`,
                    ...(isAdvancedOperation && cleanText(advanced.inf_ad_fisco)
                        ? { infAdFisco: cleanText(advanced.inf_ad_fisco) }
                        : {}),
                },
                ...(intermediary ? { infIntermed: intermediary } : {}),
                infRespTec: buildNFeInfRespTec(hydratedStore, cleanDigits(hydratedStore.cnpj), environment),
            },
        };

        if(!pilot) logNFePayloadDiagnostic(nfePayload, accessKey, getNFePayloadDiagnosticSources(hydratedStore, environment));

        if(pilot) return await completeGopPilot(pilot,{...nfePayload,...specialRecoveryMetadata({returnEntry:isReturnOperation,
            shipmentReturn:isShipmentReturn,demonstrationReturn:isDemonstrationReturn,depositReturn:isDepositReturn,key:referenceKey})},
            {...buildOutputSnapshot(valorTotal,hydratedStore,customer,issuedAt),...(isReturnOperation?{return_limits:returnQuantityLimits(returnOriginItems)}:{})});

        const { data: invoice, error: dbError } = await supabase
            .from("fiscal_invoices")
            .insert({
                organization_id: organizationId,
                store_id: input.storeId,
                work_order_id: isSaleOperation ? input.saleId || null : null,
                ...buildOutputSnapshot(valorTotal, hydratedStore, customer, issuedAt),
                tipo_documento: "NFe",
                status: "processing",
                environment,
                payload_json: isReturnOperation
                    ? { ...nfePayload, _entry_access_key: referenceKey }
                    : isShipmentReturn
                        ? isDemonstrationReturn
                            ? { ...nfePayload, _demonstration_origin_key: referenceKey }
                            : { ...nfePayload, _shipment_origin_key: referenceKey }
                        : isDepositReturn
                            ? { ...nfePayload, _transfer_deposit_origin_key: referenceKey }
                        : nfePayload,
            })
            .select()
            .single();

        if (dbError || !invoice) {
            throw dbError || new Error("Nao foi possivel gravar a NF-e no banco.");
        }

        invoiceId = invoice.id;

        const token = await getNuvemLocalToken(environment);
        const baseUrl = getNuvemLocalBaseUrl(environment);
        const response = await fetch(`${baseUrl}/nfe`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(nfePayload),
        });

        const responseText = await response.text();
        let result: any = {};
        try {
            result = responseText ? JSON.parse(responseText) : {};
        } catch {
            await supabase
                .from("fiscal_invoices")
                .update({ status: "error", error_message: `Resposta invalida da API (${response.status})` })
                .eq("id", invoiceId);
            return { success: false, error: `Resposta invalida da API (${response.status})`, invoiceId };
        }

        if (!response.ok) {
            const providerError = stringifyProviderError(result);

            await supabase
                .from("fiscal_invoices")
                .update({ status: "error", error_message: providerError })
                .eq("id", invoiceId);

            return { success: false, error: providerError || "Erro na emissao da NF-e.", invoiceId };
        }

        const providerStatus = String(result.status || "").toLowerCase();
        if (["erro", "rejeitado", "denegado"].includes(providerStatus)) {
            const code = result.autorizacao?.codigo_status || result.motivo_status || "N/A";
            const reason = result.autorizacao?.motivo_status || result.motivo || "Motivo nao informado";
            const rejectedNumber = extractNFeNumberFromAccessKey(result.chave) || nextNumber;
            if (String(code) === "539") {
                await ensureNFeSequenceAtLeast(supabase, organizationId, input.storeId, serie, rejectedNumber, environment);
            }
            await supabase
                .from("fiscal_invoices")
                .update({
                    status: "rejected",
                    nuvemfiscal_uuid: result.id,
                    chave_acesso: result.chave,
                    numero: String(rejectedNumber || ""),
                    serie: String(serie || ""),
                    error_message: `Erro ${code}: ${reason}`,
                    motivo_rejeicao: reason,
                })
                .eq("id", invoiceId);

            const retryHint = String(code) === "539" ? " A numeracao local foi ajustada; tente emitir novamente para usar o proximo numero." : "";
            return { success: false, error: `NF-e rejeitada: ${code} - ${reason}${retryHint}`, invoiceId };
        }

        const xmlContent = await fetchXmlContent(result.xml_url);
        const update: Record<string, any> = {
            status: result.status === "autorizado" ? "authorized" : "processing",
            nuvemfiscal_uuid: result.id,
            chave_acesso: result.chave,
            numero: String(result.numero || nextNumber),
            serie: String(result.serie || serie),
            xml_url: result.xml_url,
            pdf_url: result.pdf_url,
        };
        if (xmlContent) update.xml_content = xmlContent;

        await supabase.from("fiscal_invoices").update(update).eq("id", invoiceId);

        return {
            success: true,
            invoiceId,
            status: update.status,
            message: update.status === "authorized"
                ? `NF-e autorizada em ${environment === "production" ? "producao" : "homologacao"}.`
                : "NF-e em processamento.",
        };
    } catch (error: any) {
        if(pilot) return pilotActionResult(await pilot.client.failure(pilot.attempt,'RECOVERY_CONSUMER_EMISSION_FAILURE'));
        console.error("[NFe Otica] Erro na emissao:", error);
        if (invoiceId) {
            await supabase
                .from("fiscal_invoices")
                .update({ status: "error", error_message: error.message })
                .eq("id", invoiceId);
        }
        return { success: false, error: error.message || "Erro inesperado ao emitir NF-e." };
    }
}

