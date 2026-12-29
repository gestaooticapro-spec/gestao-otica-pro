export function isValidCpf(digits: string): boolean {
    if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) {
        return false;
    }

    const calcDigit = (length: number): number => {
        let sum = 0;
        for (let i = 0; i < length; i++) {
            sum += Number(digits[i]) * (length + 1 - i);
        }
        const remainder = (sum * 10) % 11;
        return remainder === 10 ? 0 : remainder;
    };

    return calcDigit(9) === Number(digits[9]) && calcDigit(10) === Number(digits[10]);
}

export function normalizePixKey(rawKey: string): string {
    const trimmed = rawKey.trim();
    if (!trimmed) return '';

    // E-mail
    if (trimmed.includes('@')) {
        return trimmed.toLowerCase();
    }

    // Chave aleatória (UUID)
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
        return trimmed.toLowerCase();
    }

    // Telefone com prefixo internacional explícito (+)
    if (trimmed.startsWith('+')) {
        const digits = trimmed.replace(/\D/g, '');
        return digits ? `+${digits}` : '';
    }

    const digits = trimmed.replace(/\D/g, '');

    // Telefone brasileiro já com DDI 55 sem "+" (12 ou 13 dígitos)
    if (/^55[1-9]{2}\d{8,9}$/.test(digits)) {
        return `+${digits}`;
    }

    // Telefone mascarado com parênteses (10 ou 11 dígitos)
    if (/[()]/.test(trimmed) && /^[1-9]{2}\d{8,9}$/.test(digits)) {
        return `+55${digits}`;
    }

    // Telefone fixo brasileiro de 10 dígitos sem máscara
    if (/^[1-9]{2}\d{8}$/.test(digits)) {
        return `+55${digits}`;
    }

    // Celular brasileiro de 11 dígitos sem "+55" e sem pontos de CPF
    if (
        digits.length === 11 &&
        !trimmed.includes('.') &&
        !isValidCpf(digits) &&
        /^[1-9]{2}9\d{8}$/.test(digits)
    ) {
        return `+55${digits}`;
    }

    // Demais casos (CPF 11 dígitos, CNPJ 14 dígitos, etc.)
    return trimmed.replace(/[^a-zA-Z0-9]/g, '');
}

export class PixPayload {
    private key: string;
    private name: string;
    private city: string;
    private amount: string | null;
    private txid: string;

    constructor(key: string, name: string, city: string, amount: number, txid: string = '***') {
        const normalizedKey = normalizePixKey(key);
        if (!normalizedKey) {
            throw new Error('Chave Pix inválida.');
        }

        const trimmedTxid = txid.trim();

        this.key = normalizedKey;
        this.name = this.normalizeString(name).substring(0, 25).trim() || 'LOJA';
        this.city = this.normalizeString(city).substring(0, 15).trim() || 'BRASIL';
        this.amount = Number.isFinite(amount) && amount > 0 ? amount.toFixed(2) : null;
        this.txid =
            trimmedTxid === '***'
                ? '***'
                : trimmedTxid.replace(/[^a-zA-Z0-9]/g, '').substring(0, 25) || '***';
    }

    private normalizeString(str: string): string {
        return str
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '') // Remove acentos
            .replace(/[^a-zA-Z0-9 ]/g, '')   // Remove caracteres especiais
            .replace(/\s+/g, ' ')            // Remove espaços duplos
            .trim()
            .toUpperCase();
    }

    private formatField(id: string, value: string): string {
        const len = value.length.toString().padStart(2, '0');
        return `${id}${len}${value}`;
    }

    public getPayload(): string {
        const payloadKey = [
            this.formatField('00', 'br.gov.bcb.pix'),
            this.formatField('01', this.key),
        ].join('');

        const fields = [
            this.formatField('00', '01'), // Payload Format Indicator
            this.formatField('26', payloadKey), // Merchant Account Information
            this.formatField('52', '0000'), // Merchant Category Code
            this.formatField('53', '986'), // Transaction Currency (BRL)
            ...(this.amount !== null ? [this.formatField('54', this.amount)] : []), // Transaction Amount
            this.formatField('58', 'BR'), // Country Code
            this.formatField('59', this.name), // Merchant Name
            this.formatField('60', this.city), // Merchant City
            this.formatField('62', this.formatField('05', this.txid)), // Additional Data Field Template (TxID)
            '6304', // CRC16 ID + Length
        ];

        const payload = fields.join('');
        const crc = this.crc16ccitt(payload).toUpperCase();
        return `${payload}${crc}`;
    }

    private crc16ccitt(str: string): string {
        let crc = 0xFFFF; // Valor inicial padrão do Pix (CRC16/CCITT-FALSE)

        for (let i = 0; i < str.length; i++) {
            crc ^= str.charCodeAt(i) << 8;
            for (let j = 0; j < 8; j++) {
                if ((crc & 0x8000) !== 0) {
                    crc = (crc << 1) ^ 0x1021;
                } else {
                    crc = crc << 1;
                }
            }
        }

        return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
    }
}
