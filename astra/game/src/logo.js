import { shade } from './characters.js';

// Chipped block lettering. The outside letters hang lower over the moon.
const letters = {
    P:'M0 1L32 0L41 8L40 31L33 40L16 41L17 65L2 60L3 10ZM16 12L16 27L25 26L26 13Z',
    U:'M0 0L16 1L15 44L25 45L26 0L41 2L39 50L30 60L9 59L1 51Z',
    M:'M0 2L14 0L23 22L31 1L45 0L46 60L31 59L32 32L23 48L14 32L15 60L0 58Z',
    K:'M0 2L16 0L15 24L27 1L44 0L28 29L44 59L26 60L15 36L16 61L1 59Z',
    I:'M0 1L23 0L22 10L19 10L19 49L23 49L23 60L0 59L1 49L4 49L4 11L0 10Z',
    N:'M0 0L14 1L27 28L26 0L41 2L40 62L27 59L15 34L16 60L1 59Z',
    V:'M0 1L16 0L22 40L28 2L44 0L31 60L14 61Z',
    A:'M0 60L10 1L34 0L45 60L29 59L28 49L17 50L15 61ZM18 37L26 36L22 14Z',
    D:'M0 0L29 1L41 13L40 47L30 59L1 60ZM16 13L15 47L25 44L25 16Z',
    E:'M0 1L36 0L35 15L16 14L15 23L31 22L30 35L16 35L15 45L37 44L35 60L1 59Z',
    R:'M1 1L32 0L40 7L40 28L32 36L44 62L26 59L16 38L16 60L0 59ZM16 13L16 26L25 25L25 13Z',
    S:'M40 3L38 19L25 14L16 14L16 23L33 25L41 34L39 54L32 63L1 60L2 44L24 48L25 39L8 36L0 29L2 8L10 0Z'
};
const width = { M:46, I:23, K:44, E:37, R:44, V:44, A:45 };

export function logo(c) {
    function line(text,top,span,colors) {
        const length=[...text].reduce((a,b)=>a+(width[b]||41)+4,0)-4;
        c.save();
        c.translate(0,top);
        c.scale(span/length,2.23);
        for (const pass of [0,1,2,3]) {
            let x=-length/2;
            for (const ch of text) {
                const w=width[ch]||41;
                const tilt=(x+w*.5)/length;
                c.save();
                c.translate(x,tilt*tilt*43);
                c.rotate(tilt*.16);
                const p=new Path2D(letters[ch]);
                if (pass<3) {
                    c.translate(0,[6,4,0][pass]);
                    c.strokeStyle=['#100820','#a62d32','#210d30'][pass];
                    c.lineWidth=[13,7,5][pass];
                    c.stroke(p);
                    c.fillStyle=c.strokeStyle;
                    c.fill(p,'evenodd');
                } else {
                    c.fillStyle=shade(c,0,60,...colors);
                    c.fill(p,'evenodd');
                    c.clip(p,'evenodd');
                    c.translate(0,2);
                    c.lineWidth=1.25;
                    c.strokeStyle='#fffbd88c';
                    c.stroke(p);
                    c.fillStyle='#7f1e3675';
                    c.fill(new Path2D('M0 28L6 31L0 32Z M10 60L8 50L6 60Z'));
                }
                c.restore();
                x+=w+4;
            }
        }
        c.restore();
    }
    line('PUMPKIN',-166,713,['#fffde5','#ffed91','#ffb124']);
    line('INVADERS',-27,790,['#ffdd49','#ff8a13','#ff4b20']);
}
