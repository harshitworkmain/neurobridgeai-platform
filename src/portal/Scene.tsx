/** A grown-up and a child crossing a bridge, with a kite. Decoration only. */
const top = (x: number) => { // height of the bridge at x
    const t = x / 800;
    return (1 - t) ** 3 * 440 + 3 * (1 - t) ** 2 * t * 300 + 3 * (1 - t) * t * t * 300 + t ** 3 * 440;
};
const rail = Array.from({ length: 19 }, (_, i) => 40 + i * 40);

function Marigold({ x, y, r }: { x: number; y: number; r: number }) {
    return (
        <g transform={`translate(${x} ${y})`}>
            <path d={`M0 0 C-4 40 6 70 0 130`} stroke="#0c4f43" strokeWidth="6" fill="none" />
            <path d="M0 60 C-30 40 -44 56 -48 74 C-26 80 -10 76 0 60Z M0 84 C26 66 42 80 46 96 C26 104 10 100 0 84Z" fill="#17705b" />
            {Array.from({ length: 10 }, (_, i) => <circle key={i} r={r * 0.36} cx={Math.cos(i * 0.628) * r * 0.72} cy={Math.sin(i * 0.628) * r * 0.72} fill={i > 4 ? '#ffb01f' : '#f08c00'} />)}
            <circle r={r * 0.66} fill="#ffc64d" /><circle r={r * 0.34} fill="#f08c00" />
        </g>
    );
}

export function Scene({ className = '', slice = 'xMidYMax' }: { className?: string; slice?: string }) {
    return (
        <svg viewBox="0 0 800 640" preserveAspectRatio={`${slice} slice`} aria-hidden="true" className={className}>
            <defs>
                <linearGradient id="nb-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#09464a" /><stop offset="1" stopColor="#4fa69d" /></linearGradient>
                <linearGradient id="nb-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#176f70" /><stop offset="1" stopColor="#083c41" /></linearGradient>
                <clipPath id="nb-above"><rect width="800" height="452" /></clipPath>
            </defs>
            <rect width="800" height="640" fill="url(#nb-sky)" />
            <g clipPath="url(#nb-above)">
                <g className="sun"><circle cx="548" cy="330" r="168" fill="#ffd273" opacity=".22" /><circle cx="548" cy="330" r="118" fill="#ffbe3d" /></g>
                <path d="M0 372 C90 300 170 310 260 356 C340 300 420 330 520 372 C620 320 710 318 800 360 V460 H0Z" fill="#2f8b86" />
                <path d="M0 418 C120 368 220 392 330 424 C470 386 620 396 800 414 V460 H0Z" fill="#1b7473" />
            </g>
            <rect y="452" width="800" height="188" fill="url(#nb-water)" />
            {[[470, 470, 150], [500, 494, 96], [452, 520, 120], [520, 548, 60], [110, 500, 90], [180, 540, 60]].map(([x, y, w]) => <rect key={y + x} x={x} y={y} width={w} height="6" rx="3" fill={x > 400 ? '#ffce66' : '#4fa69d'} opacity=".55" />)}

            {/* the bridge */}
            <path d="M250 380 H296 L304 520 H242Z M504 380 H550 L558 520 H496Z" fill="#e6cf9d" />
            <path d="M282 380 H296 L304 520 H286Z M536 380 H550 L558 520 H540Z" fill="#c7a86c" />
            <path d="M0 440 C200 253 600 253 800 440 V486 C740 430 640 398 540 398 C500 398 470 420 400 420 C330 420 300 398 260 398 C160 398 60 430 0 486Z" transform="translate(0 6)" fill="#f7e9cb" />
            <path d="M0 486 C60 430 160 398 260 398 C300 398 330 420 400 420 C470 420 500 398 540 398 C640 398 740 430 800 486 V502 C740 446 640 413 540 413 C500 413 470 434 400 434 C330 434 300 413 260 413 C160 413 60 446 0 502Z" fill="#c7a86c" />
            {rail.map(x => <line key={x} x1={x} x2={x} y1={top(x) + 8} y2={top(x) - 26} stroke="#fff6e3" strokeWidth="4" />)}
            <path d={`M${rail.map(x => `${x} ${top(x) - 27}`).join(' L')}`} stroke="#fff6e3" strokeWidth="6" fill="none" strokeLinejoin="round" strokeLinecap="round" />

            {/* the kite */}
            <path d="M436 268 C500 220 560 180 652 122" stroke="#fff6e3" strokeWidth="2" fill="none" opacity=".8" />
            <g className="kite">
                <path d="M660 58 L706 112 L652 172 L616 108Z" fill="#f2695c" /><path d="M660 58 L706 112 L652 172Z" fill="#d94f45" />
                <path d="M652 172 C640 196 664 206 650 232" stroke="#ffbe3d" strokeWidth="6" fill="none" strokeLinecap="round" />
            </g>

            {/* the grown-up */}
            <g>
                <path d="M344 338 L340 304 H376 L374 338 H362 L358 314 L354 338Z" fill="#0b3b40" />
                <path d="M338 312 C336 268 340 244 358 244 C377 244 381 268 380 312Z" fill="#f2695c" />
                <path d="M360 244 C378 245 381 268 380 312 H366 C370 288 368 262 360 244Z" fill="#d94f45" />
                <path d="M372 260 C386 276 392 288 402 294" stroke="#f2695c" strokeWidth="9" strokeLinecap="round" fill="none" />
                <circle cx="359" cy="225" r="17" fill="#a9683f" />
                <path d="M341 228 C336 200 356 200 363 203 C378 206 378 220 375 224 C366 222 360 216 356 214 C352 222 350 232 350 244 C343 244 341 238 341 228Z" fill="#1b1413" />
            </g>
            {/* the child */}
            <g>
                <path d="M406 336 L405 312 H430 L429 336 H420 L418 320 L415 336Z" fill="#09464a" />
                <path d="M403 318 C402 288 406 276 418 276 C430 276 434 288 433 318Z" fill="#ffffff" />
                <path d="M420 276 C431 277 434 288 433 318 H424 C427 302 426 288 420 276Z" fill="#dbe8e3" />
                <path d="M408 284 L402 294 M428 284 L437 268" stroke="#a9683f" strokeWidth="7" strokeLinecap="round" />
                <circle cx="418" cy="262" r="14" fill="#b9774a" />
                <path d="M404 262 C402 242 420 242 426 247 C433 250 433 258 431 261 C422 260 416 256 412 253 C409 258 407 262 404 262Z" fill="#1b1413" />
            </g>

            <Marigold x={74} y={548} r={42} /><Marigold x={150} y={586} r={30} /><Marigold x={18} y={596} r={34} />
            <Marigold x={738} y={566} r={38} /><Marigold x={672} y={604} r={26} />
        </svg>
    );
}
