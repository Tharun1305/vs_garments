import net from "node:net";

const CMD_CONNECT = 1000;
const CMD_EXIT = 1001;
const CMD_ENABLEDEVICE = 1002;
const CMD_OPTIONS_RRQ = 11;
const CMD_AUTH = 1102;
const CMD_GET_TIME = 201;
const CMD_GET_FREE_SIZES = 50;
const CMD_USER_WRQ = 8;
const CMD_REFRESHDATA = 1013;
const CMD_PREPARE_DATA = 1500;
const CMD_DATA = 1501;
const CMD_FREE_DATA = 1502;
const CMD_DATA_WRRQ = 1503;
const CMD_DATA_RDY = 1504;
const CMD_ACK_OK = 2000;
const CMD_ACK_UNAUTH = 2005;

export type EsslVerifyMode = "Fingerprint" | "Face" | "Password" | "Card" | "Unknown";
export type EsslPunchType = "IN" | "OUT" | "UNKNOWN";

export interface EsslDeviceInfo {
  userCounts: number;
  logCounts: number;
  logCapacity: number;
  serialNumber?: string;
  deviceTime?: string;
}

export interface EsslDeviceUser {
  uid: number;
  role: number;
  userId: string;
  name: string;
  hasPassword: boolean;
  cardNumber: string;
}

export interface EsslAttendanceLog {
  userSn: number;
  deviceUserId: string;
  recordTime: Date;
  workDate: string; // YYYY-MM-DD (device local time)
  time: string; // HH:mm
  second: number; // SS (00-59)
  verifyState: number;
  inOutState: number;
  verifyMode: EsslVerifyMode;
  punchType: EsslPunchType;
}

export function mapVerifyMode(state: number): EsslVerifyMode {
  switch (state) {
    case 0:
    case 3:
      return "Password";
    case 1:
      return "Fingerprint";
    case 2:
    case 4:
      return "Card";
    case 15:
      return "Face";
    default:
      return "Unknown";
  }
}

export function mapPunchType(inOutState: number): EsslPunchType {
  switch (inOutState) {
    case 0:
    case 3:
    case 4:
      return "IN";
    case 1:
    case 2:
    case 5:
      return "OUT";
    default:
      return "UNKNOWN";
  }
}

export function sanitizeDeviceAsciiName(name: string): string {
  // X2008 72-byte user record reserves bytes 11..34 (24 bytes, NUL-terminated ASCII)
  return name
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 23);
}

export function patchUserRecord72Name(raw72: Buffer, newName: string): Buffer {
  if (raw72.length !== 72) {
    throw new Error(`Expected 72-byte user record, got ${raw72.length}`);
  }
  const copy = Buffer.from(raw72);
  const asciiName = sanitizeDeviceAsciiName(newName);
  copy.fill(0, 11, 35);
  if (asciiName.length > 0) {
    copy.write(asciiName, 11, 23, "ascii");
  }
  return copy;
}

function createChecksum(buf: Buffer): number {
  let chksum = 0;
  for (let i = 0; i < buf.length; i += 2) {
    const val = i + 1 < buf.length ? buf.readUInt16LE(i) : buf[i];
    chksum += val;
    if (chksum > 0xffff) chksum -= 0xffff;
  }
  return ~chksum & 0xffff;
}

function makeCommKey(key: number, sessionId: number, ticks = 50): Buffer {
  let k = 0;
  for (let i = 0; i < 32; i++) {
    k = (k << 1) | ((key & (1 << i)) !== 0 ? 1 : 0);
  }
  k = (k + sessionId) >>> 0;
  const buf = Buffer.alloc(4);
  buf.writeUInt32LE(k, 0);
  buf[0] ^= 0x5a;
  buf[1] ^= 0x4b;
  buf[2] ^= 0x53;
  buf[3] ^= 0x4f;
  const h1 = buf.readUInt16LE(0);
  const h2 = buf.readUInt16LE(2);
  buf.writeUInt16LE(h2, 0);
  buf.writeUInt16LE(h1, 2);
  const b = ticks & 0xff;
  buf[0] ^= b;
  buf[1] ^= b;
  buf[2] = b;
  buf[3] ^= b;
  return buf;
}

function buildTcpPacket(
  command: number,
  sessionId: number,
  replyId: number,
  data: Buffer = Buffer.alloc(0)
): Buffer {
  const pktLen = 8 + data.length;
  const payload = Buffer.alloc(pktLen);
  payload.writeUInt16LE(command, 0);
  payload.writeUInt16LE(0, 2);
  payload.writeUInt16LE(sessionId, 4);
  payload.writeUInt16LE(replyId, 6);
  if (data.length > 0) data.copy(payload, 8);
  payload.writeUInt16LE(createChecksum(payload), 2);

  const tcpHeader = Buffer.alloc(8);
  tcpHeader.writeUInt16LE(0x5050, 0);
  tcpHeader.writeUInt16LE(0x7d82, 2);
  tcpHeader.writeUInt32LE(pktLen, 4);
  return Buffer.concat([tcpHeader, payload]);
}

export function decodeZktecoTime(num: number): {
  date: Date;
  workDate: string;
  time: string;
  second: number;
  year: number;
} {
  const second = num % 60;
  num = Math.floor(num / 60);
  const minute = num % 60;
  num = Math.floor(num / 60);
  const hour = num % 24;
  num = Math.floor(num / 24);
  const day = (num % 31) + 1;
  num = Math.floor(num / 31);
  const month = num % 12;
  num = Math.floor(num / 12);
  const year = num + 2000;

  const pad = (n: number) => String(n).padStart(2, "0");
  const workDate = `${year}-${pad(month + 1)}-${pad(day)}`;
  const time = `${pad(hour)}:${pad(minute)}`;
  const date = new Date(year, month, day, hour, minute, second);
  return { date, workDate, time, second, year };
}

export function parseAttendanceRecords40(body: Buffer): EsslAttendanceLog[] {
  const RECORD_SIZE = 40;
  const records: EsslAttendanceLog[] = [];
  for (let off = 0; off + RECORD_SIZE <= body.length; off += RECORD_SIZE) {
    const rec = body.subarray(off, off + RECORD_SIZE);
    const userSn = rec.readUInt16LE(0);
    const deviceUserId = rec.subarray(2, 26).toString("ascii").split("\0")[0].trim();
    const verifyState = rec.readUInt8(26);
    const timeNum = rec.readUInt32LE(27);
    const inOutState = rec.readUInt8(31);
    const decoded = decodeZktecoTime(timeNum);
    if (deviceUserId && decoded.year >= 2020) {
      records.push({
        userSn,
        deviceUserId,
        recordTime: decoded.date,
        workDate: decoded.workDate,
        time: decoded.time,
        second: decoded.second,
        verifyState,
        inOutState,
        verifyMode: mapVerifyMode(verifyState),
        punchType: mapPunchType(inOutState),
      });
    }
  }
  return records;
}

export class EsslTcpClient {
  private socket = new net.Socket();
  private sessionId = 0;
  private replyId = 0;
  private recvBuf = Buffer.alloc(0);
  private packetQueue: Array<{
    cmd: number;
    sessionId: number;
    replyId: number;
    data: Buffer;
  }> = [];
  private waiters: Array<{
    resolve: (pkt: { cmd: number; sessionId: number; replyId: number; data: Buffer }) => void;
    reject: (err: Error) => void;
  }> = [];
  private closedError: Error | null = null;

  constructor(
    private host: string,
    private port = 4370,
    private commKey = 0,
    private timeoutMs = 15000
  ) {}

  private failAllWaiters(err: Error): void {
    if (!this.closedError) this.closedError = err;
    while (this.waiters.length > 0) {
      const w = this.waiters.shift()!;
      w.reject(err);
    }
  }

  private pushWaiter(): void {
    while (this.packetQueue.length > 0 && this.waiters.length > 0) {
      const w = this.waiters.shift()!;
      w.resolve(this.packetQueue.shift()!);
    }
  }

  private async nextPacket(timeoutMs = this.timeoutMs): Promise<{
    cmd: number;
    sessionId: number;
    replyId: number;
    data: Buffer;
  }> {
    if (this.packetQueue.length > 0) {
      return this.packetQueue.shift()!;
    }
    if (this.closedError) {
      throw this.closedError;
    }
    return new Promise((resolve, reject) => {
      const waiter = {
        resolve: (pkt: { cmd: number; sessionId: number; replyId: number; data: Buffer }) => {
          clearTimeout(timer);
          resolve(pkt);
        },
        reject: (err: Error) => {
          clearTimeout(timer);
          reject(err);
        },
      };
      const timer = setTimeout(() => {
        const idx = this.waiters.indexOf(waiter);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new Error(`Timeout waiting for eSSL response from ${this.host}:${this.port}`));
      }, timeoutMs);
      this.waiters.push(waiter);
    });
  }

  async connect(): Promise<void> {
    this.socket.setTimeout(this.timeoutMs);

    // Persistent lifecycle handlers so mid-transfer ECONNRESET/close never crash the process
    this.socket.on("error", (err) => {
      this.failAllWaiters(err instanceof Error ? err : new Error(String(err)));
      this.socket.destroy();
    });

    this.socket.on("timeout", () => {
      this.failAllWaiters(
        new Error(`TCP socket timeout talking to eSSL ${this.host}:${this.port}`)
      );
      this.socket.destroy();
    });

    this.socket.on("close", (hadError) => {
      this.failAllWaiters(
        new Error(
          hadError
            ? `eSSL TCP connection closed with error (${this.host}:${this.port})`
            : `eSSL TCP connection closed (${this.host}:${this.port})`
        )
      );
    });

    await new Promise<void>((resolve, reject) => {
      const connectTimer = setTimeout(() => {
        const err = new Error(
          `Connection timed out to ${this.host}:${this.port}. Ensure this server is on the same Wi-Fi/LAN as the eSSL device.`
        );
        this.failAllWaiters(err);
        this.socket.destroy();
        reject(err);
      }, 6000);

      const onEarlyErr = (err: Error) => {
        clearTimeout(connectTimer);
        reject(err);
      };

      this.socket.once("error", onEarlyErr);
      this.socket.connect(this.port, this.host, () => {
        clearTimeout(connectTimer);
        this.socket.removeListener("error", onEarlyErr);
        resolve();
      });
    });

    this.socket.on("data", (chunk) => {
      this.recvBuf = Buffer.concat([this.recvBuf, chunk]);
      while (this.recvBuf.length >= 16) {
        if (
          this.recvBuf[0] !== 0x50 ||
          this.recvBuf[1] !== 0x50 ||
          this.recvBuf[2] !== 0x82 ||
          this.recvBuf[3] !== 0x7d
        ) {
          const idx = this.recvBuf.indexOf(Buffer.from([0x50, 0x50, 0x82, 0x7d]), 1);
          if (idx < 0) {
            this.recvBuf = Buffer.alloc(0);
            break;
          }
          this.recvBuf = this.recvBuf.subarray(idx);
          if (this.recvBuf.length < 16) break;
        }
        const pktLen = this.recvBuf.readUInt32LE(4);
        if (this.recvBuf.length < 8 + pktLen) break;

        const payload = this.recvBuf.subarray(8, 8 + pktLen);
        this.recvBuf = this.recvBuf.subarray(8 + pktLen);

        const cmd = payload.readUInt16LE(0);
        const sessionId = payload.readUInt16LE(4);
        const replyId = payload.readUInt16LE(6);
        const data = payload.subarray(8);
        this.packetQueue.push({ cmd, sessionId, replyId, data });
      }
      this.pushWaiter();
    });

    this.socket.write(buildTcpPacket(CMD_CONNECT, 0, 0));
    const res = await this.nextPacket();
    this.sessionId = res.sessionId;
    this.replyId = res.replyId;

    if (res.cmd === CMD_ACK_UNAUTH) {
      this.replyId++;
      this.socket.write(
        buildTcpPacket(
          CMD_AUTH,
          this.sessionId,
          this.replyId,
          makeCommKey(this.commKey, this.sessionId)
        )
      );
      const authRes = await this.nextPacket();
      if (authRes.cmd !== CMD_ACK_OK) {
        throw new Error(`eSSL Comm Key authentication failed (cmd=${authRes.cmd})`);
      }
    } else if (res.cmd !== CMD_ACK_OK) {
      throw new Error(`eSSL connect failed (cmd=${res.cmd})`);
    }
  }

  private async exec(cmd: number, data: Buffer = Buffer.alloc(0)) {
    this.replyId++;
    this.socket.write(buildTcpPacket(cmd, this.sessionId, this.replyId, data));
    return this.nextPacket();
  }

  private async readLargeData(reqData: Buffer): Promise<Buffer> {
    await this.exec(CMD_FREE_DATA).catch(() => undefined);
    this.packetQueue.length = 0;
    let reply = await this.exec(CMD_DATA_WRRQ, reqData);
    while (reply.cmd === CMD_ACK_OK && reply.data.length < 5) {
      reply = await this.nextPacket();
    }

    if (reply.cmd === CMD_DATA) {
      return reply.data;
    }
    if (reply.cmd !== CMD_ACK_OK && reply.cmd !== CMD_PREPARE_DATA) {
      throw new Error(`Unexpected eSSL response cmd=${reply.cmd}`);
    }

    const totalSize = reply.data.readUInt32LE(1);
    const MAX_CHUNK = 65472;
    const chunks: Buffer[] = [];
    let received = 0;

    while (received < totalSize) {
      const toRead = Math.min(MAX_CHUNK, totalSize - received);
      const req = Buffer.alloc(8);
      req.writeUInt32LE(received, 0);
      req.writeUInt32LE(toRead, 4);
      this.replyId++;
      this.socket.write(buildTcpPacket(CMD_DATA_RDY, this.sessionId, this.replyId, req));

      let pkt = await this.nextPacket(20000);
      while (pkt.cmd === CMD_ACK_OK) {
        pkt = await this.nextPacket(20000);
      }

      if (pkt.cmd === CMD_PREPARE_DATA) {
        let chunkBuf = Buffer.alloc(0);
        while (chunkBuf.length < toRead) {
          const dataPkt = await this.nextPacket(20000);
          if (dataPkt.cmd === CMD_DATA) {
            chunkBuf = Buffer.concat([chunkBuf, dataPkt.data]);
          } else if (dataPkt.cmd === CMD_ACK_OK) {
            break;
          }
        }
        const slice = chunkBuf.subarray(0, toRead);
        chunks.push(slice);
        received += slice.length;
        if (this.packetQueue.length > 0 && this.packetQueue[0].cmd === CMD_ACK_OK) {
          this.packetQueue.shift();
        }
      } else if (pkt.cmd === CMD_DATA) {
        const slice = pkt.data.subarray(0, toRead);
        chunks.push(slice);
        received += slice.length;
      } else {
        throw new Error(`Unexpected eSSL chunk cmd=${pkt.cmd}`);
      }
    }

    await this.exec(CMD_FREE_DATA).catch(() => undefined);
    this.packetQueue.length = 0;
    return Buffer.concat(chunks);
  }

  async getSerialNumber(): Promise<string> {
    const res = await this.exec(
      CMD_OPTIONS_RRQ,
      Buffer.from("~SerialNumber\0", "ascii")
    );
    const raw = res.data.toString("ascii").split("\0")[0].trim();
    const eqIdx = raw.indexOf("=");
    return eqIdx >= 0 ? raw.slice(eqIdx + 1).trim() : raw;
  }

  async getDeviceTime(): Promise<{
    deviceTimeStr: string;
    deviceDate: Date;
  }> {
    const res = await this.exec(CMD_GET_TIME);
    if (res.data.length < 4) {
      throw new Error("Invalid CMD_GET_TIME response");
    }
    const timeNum = res.data.readUInt32LE(0);
    const decoded = decodeZktecoTime(timeNum);
    return {
      deviceTimeStr: `${decoded.workDate} ${decoded.time}`,
      deviceDate: decoded.date,
    };
  }

  async getInfo(): Promise<EsslDeviceInfo> {
    const res = await this.exec(CMD_GET_FREE_SIZES);
    const serialNumber = await this.getSerialNumber().catch(() => undefined);
    const dt = await this.getDeviceTime().catch(() => undefined);
    return {
      userCounts: res.data.length >= 20 ? res.data.readUIntLE(16, 4) : 0,
      logCounts: res.data.length >= 36 ? res.data.readUIntLE(32, 4) : 0,
      logCapacity: res.data.length >= 76 ? res.data.readUIntLE(72, 4) : 0,
      serialNumber,
      deviceTime: dt?.deviceTimeStr,
    };
  }

  async getUsersRaw(): Promise<{ users: EsslDeviceUser[]; rawRecords: Map<string, Buffer> }> {
    const req = Buffer.from([0x01, 0x09, 0x00, 0x05, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const buf = await this.readLargeData(req);
    const body = buf.subarray(4);
    const USER_PACKET_SIZE = 72;
    const users: EsslDeviceUser[] = [];
    const rawRecords = new Map<string, Buffer>();
    for (let off = 0; off + USER_PACKET_SIZE <= body.length; off += USER_PACKET_SIZE) {
      const rec = Buffer.from(body.subarray(off, off + USER_PACKET_SIZE));
      const uid = rec.readUInt16LE(0);
      const role = rec.readUInt8(2);
      const rawPassword = rec.subarray(3, 11).toString("ascii").split("\0")[0].trim();
      const hasPassword = rawPassword.length > 0;
      const name = rec.subarray(11, 35).toString("ascii").split("\0")[0].trim();
      const cardNum = rec.readUInt32LE(35);
      const cardNumber = cardNum > 0 ? String(cardNum) : "";
      const userId = rec.subarray(48, 57).toString("ascii").split("\0")[0].trim();
      if (userId) {
        users.push({ uid, role, userId, name, hasPassword, cardNumber });
        rawRecords.set(userId, rec);
      }
    }
    return { users, rawRecords };
  }

  async getUsers(): Promise<EsslDeviceUser[]> {
    const { users } = await this.getUsersRaw();
    return users;
  }

  /**
   * Updates ONLY the 24-byte ASCII name field (bytes 11..34) of an existing user
   * via CMD_USER_WRQ (8) + CMD_REFRESHDATA (1013), preserving uid, role, password,
   * cardNumber, group/tz, userId, and all enrolled fingerprint/face templates.
   * Reads the user back from the device to confirm the update.
   */
  async updateUserName(
    userId: string,
    newName: string
  ): Promise<{ verified: boolean; user: EsslDeviceUser }> {
    const { rawRecords } = await this.getUsersRaw();
    const existingRec = rawRecords.get(userId.trim());
    if (!existingRec) {
      throw new Error(`Device user PIN ${userId} not found on eSSL machine`);
    }

    const patched = patchUserRecord72Name(existingRec, newName);
    const wrRes = await this.exec(CMD_USER_WRQ, patched);
    if (wrRes.cmd !== CMD_ACK_OK) {
      throw new Error(`CMD_USER_WRQ rejected with cmd=${wrRes.cmd}`);
    }
    await this.exec(CMD_REFRESHDATA).catch(() => undefined);

    const updatedUsers = await this.getUsers();
    const readBack = updatedUsers.find((u) => u.userId === userId.trim());
    if (!readBack) {
      throw new Error(`Verification read-back failed: PIN ${userId} missing`);
    }
    const expectedName = sanitizeDeviceAsciiName(newName);
    const verified = readBack.name === expectedName;
    return { verified, user: readBack };
  }

  async getAttendances(): Promise<EsslAttendanceLog[]> {
    const req = Buffer.from([0x01, 0x0d, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const buf = await this.readLargeData(req);
    return parseAttendanceRecords40(buf.subarray(4));
  }

  async disconnect(): Promise<void> {
    try {
      if (!this.closedError) {
        await this.exec(CMD_ENABLEDEVICE).catch(() => undefined);
        await this.exec(CMD_EXIT).catch(() => undefined);
      }
    } finally {
      this.socket.removeAllListeners();
      this.socket.destroy();
    }
  }
}

export async function testEsslDeviceConnection(
  host = "192.168.1.201",
  port = 4370,
  commKey = 0
): Promise<{
  connected: true;
  host: string;
  port: number;
  latencyMs: number;
  userCounts: number;
  logCounts: number;
  logCapacity: number;
  serialNumber?: string;
  deviceTime?: string;
}> {
  const started = Date.now();
  const client = new EsslTcpClient(host, port, commKey);
  try {
    await client.connect();
    const info = await client.getInfo();
    return {
      connected: true,
      host,
      port,
      latencyMs: Date.now() - started,
      ...info,
    };
  } finally {
    await client.disconnect().catch(() => undefined);
  }
}

export async function fetchAllFromEsslDevice(
  host = "192.168.1.201",
  port = 4370,
  commKey = 0
): Promise<{
  info: EsslDeviceInfo;
  users: EsslDeviceUser[];
  attendances: EsslAttendanceLog[];
}> {
  const client = new EsslTcpClient(host, port, commKey);
  try {
    await client.connect();
    const info = await client.getInfo();
    const users = await client.getUsers();
    const attendances = await client.getAttendances();
    return { info, users, attendances };
  } finally {
    await client.disconnect().catch(() => undefined);
  }
}
