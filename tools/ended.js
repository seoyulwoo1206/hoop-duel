// npm test가 검사마다 먼저 읽힌다(node -r): 검사가 끝까지 돌지 않고 조용히 멈추면 실패로 만든다
//  기다리던 일이 영영 안 끝나면 node는 할 일이 없다고 보고 성공(0)으로 끝난다. 그래서 모든 검사는 끝에서 process.exit를 부르고, 그러지 않고 끝나면 여기로 온다
if (require('worker_threads').isMainThread) process.on('beforeExit', () => { console.log('실패 · 검사가 끝까지 돌지 않고 멈춤(끝에서 process.exit를 부르지 않음)'); process.exit(1); });
