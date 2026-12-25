import { path, oval, shade, pumpkin, costume, wing, bat } from './characters.js';
import { logo } from './logo.js';

export const COLORS = ['#7fffee', '#e492ff', '#56caff', '#ffea56', '#ff82be'];
export function paint(tile) {
    for (let kind=0;kind<3;kind++) {
        for (let face=0;face<3;face++) tile('boss'+kind+face,384,384,c=>{
            c.scale(1.46,1.46);
            pumpkin(c,face,kind);
            costume(c,kind);
        });
    }
    tile('logo',864,360,logo);
    tile('wing',216,160,c=>{
        c.translate(-98,0);
        c.scale(2,2);
        wing(c);
    });
    for (const [name,color] of Object.entries({smoke:'#aa72c5',glow:'#2bffef',fire:'#ff6319'})) {
        tile(name,128,128,c=>{
            const g=c.createRadialGradient(0,0,0,0,0,64);
            g.addColorStop(0,color);
            g.addColorStop(.43,color+'66');
            g.addColorStop(1,color+'00');
            oval(c,0,0,64,64,g);
        });
    }
    tile('ring',160,160,c=>{
        c.beginPath();
        c.arc(0,0,76,0,Math.PI*2);
        c.strokeStyle='#ceffff';
        c.lineWidth=4;
        c.stroke();
    });
    tile('star',48,48,c=>path(c,'M0 -24Q1 -2 19 0Q1 2 0 24Q-1 2 -19 0Q-1 -2 0 -24','#fff6af'));
    tile('spark',96,96,c=>path(c,'M0 -47L6 -10L31 -29L11 -4L48 0L10 5L22 22L5 11L0 48L-5 9L-34 30L-12 4L-48 0L-10 -4L-24 -22L-5 -12Z','#fcfff0'));
    tile('seed',24,24,c=>oval(c,0,0,6,11,'#ffdc6e'));
    tile('rind',48,48,c=>path(c,'M-22 -11L9 -19L21 5Q8 21 -13 19Z','#ff7916','#ffca45',4));
    for (let face=0;face<3;face++) tile('jack'+face,192,192,c=>pumpkin(c,face,-1));
    tile('swarm',96,40,c=>path(c,'M0 17Q-10 1 -20 11Q-26 -1 -33 5L-47 -17Q-18 -15 -8 -5L-6 -13L0 -8L6 -13L8 -5Q18 -15 47 -17L33 5Q26 -1 20 11Q10 1 0 17','#1d1034'));
    tile('arc',600,192,c=>{
        path(c,'M-229 -80C-520 109 363 167 249 -73C307 143 -469 84 -229 -80','#73ffeb');
        path(c,'M254 -25Q235 103 -178 34Q206 115 254 -25','white');
    });
    tile('bat',192,112,bat);
    tile('knife',36,110,c=>{
        path(c,'M0 -54L11 12L0 29L-11 12Z','#8affe4','#1faab9',2);
        path(c,'M0 -54L0 22L-10 11Z','#fff');
        path(c,'M-17 12L0 18L17 12L13 24H4V43H-4V24L-13 24Z','#ffbb3a','#5b312f',2);
    });
    tile('moon',144,144,c=>{
        path(c,'M56 -43A69 69 0 1 0 56 43C-53 79 -53 -79 56 -43','#fff','#29fbd9',3);
        path(c,'M12 -57Q-111 0 12 57Q-136 0 12 -57','#45dfea');
    });
    tile('orb',72,96,c=>{
        path(c,'M-31 9Q-32 -15 -10 -41L-11 -17L8 -48Q4 -23 17 -13L21 -29Q51 31 0 44Q-31 40 -31 9','#ff2759','#360e3b',3);
        oval(c,0,15,21,21,'#ffae25');
        oval(c,0,16,13,13,'#fff6dd');
    });
    tile('warning',32,32,c=>{
        c.fillStyle='#ff2375';
        c.fillRect(-16,-16,32,32);
        c.fillStyle='#ffddab';
        c.fillRect(-16,-16,1,32);
        c.fillRect(15,-16,1,32);
    });
    tile('mark',64,64,c=>{
        path(c,'M0 -29L29 24H-29Z','#eb1c5c','#fff7bd',4);
        path(c,'M0 -11V6M0 14V15',null,'#fff',6);
    });
    tile('candy',80,80,c=>{
        path(c,'M-31 29L-9 -31Q0 -45 9 -31L31 29Z','#ffe697','#470d34',6);
        path(c,'M-22 3L-12 -21H12L22 3Z','#ff6f14');
        path(c,'M-30 27L-22 3H22L30 27Z','#ff2756');
    });
    tile('beam',24,80,c=>{
        c.fillStyle=shade(c,-40,40,'#9cfeff','#00ffff');
        c.fillRect(-12,-40,24,80);
        c.fillStyle='white';
        c.fillRect(-6,-40,12,80);
    });
    const icons=[
        'M-5 -30H5V22H-5Z M-20 -8L-10 6L-21 18Z M20 -8L10 6L21 18Z',
        'M-32 -21L-9 -13L-5 14L-15 9L-22 19Z M32 -21L9 -13L5 14L15 9L22 19Z',
        'M-23 -19L0 -27L23 -19L21 7L0 28L-21 7Z',
        'M0 -29L24 -3H9V26H-9V-3H-24Z',
        'M-22 15L19 -27L13 10L-10 20L-20 30Z'
    ];
    COLORS.forEach((color,i)=>tile('drop'+i,96,96,c=>{
        oval(c,0,0,47,47,'#1f0b38');
        oval(c,0,0,43,43,color);
        oval(c,0,0,36,36,'#231945');
        path(c,icons[i],color);
        path(c,'M-29 -22Q-14 -43 17 -33',null,'white',4);
    }));
}
