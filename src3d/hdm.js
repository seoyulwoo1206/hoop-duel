// 3D 모델 압축(HDM2) 풀기·묶기에서 같이 쓰는 부분. [사용자 요청 2026-12-23] "받는 용량(약 10.7MB)을 줄여줘"
//  GLB의 점·법선·UV·뼈 비중·면 번호를 '앞 값과의 차이'로 바꾸고 바이트 자리끼리 모아 두면 훨씬 잘 줄어든다.
//  위치(float32)만 16비트로 줄인다(키 1.8m 기준 오차 약 0.03mm). 나머지는 원본과 1비트도 다르지 않다.
//  꾸러미: [머리말 길이 u32][머리말 JSON][뷰 데이터…] 를 통째로 deflate
export function unpack(u8) { // → 원래 GLB(ArrayBuffer)
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), ml = dv.getUint32(0, true);
  const M = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + ml))), out = new Uint8Array(M.size); let p = 4 + ml;
  for (const [o, l, w, n, q] of M.parts) { // 시작, 길이, 값 하나의 바이트 수(0 = 그대로, 1, 2, 3 = 면 번호, 4 = 위치), 한 점의 값 개수, 위치 범위
    if (!w) { out.set(u8.subarray(p, p + l), o); p += l; continue; }
    if (w === 1) { const c = l / n; for (let k = 0; k < n; k++) { let v = 0; for (let i = 0; i < c; i++) { v = (v + u8[p + k * c + i]) & 255; out[o + i * n + k] = v; } } p += l; continue; }
    if (w === 3) { // 면 번호
      const c = l / 2, od = new DataView(out.buffer, o, l); let hw = 0; for (let i = 0; i < c; i++) { const z = u8[p + i] | (u8[p + c + i] << 8); od.setUint16(i * 2, hw - z, true); if (z === 0) hw++; } p += l; continue; }
    const c = (w === 2 ? l / 2 : l / 4) / n, lo = p, hi = p + c * n, od = new DataView(out.buffer, o, l);
    for (let k = 0; k < n; k++) { let v = 0; for (let i = 0; i < c; i++) {
      const z = u8[lo + k * c + i] | (u8[hi + k * c + i] << 8); v = (v + ((z >>> 1) ^ -(z & 1))) & 65535;
      if (w === 2) od.setUint16((i * n + k) * 2, v, true); else od.setFloat32((i * n + k) * 4, q[k] + v * q[n + k], true); } }
    p += c * n * 2;
  }
  return out.buffer;
}
