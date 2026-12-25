export const WORLD = {
    PLAY_MIN_X: -6.2,
    PLAY_MAX_X: 6.2,
    PLAYER_Z: 7.4,
    BREACH_Z: 6.1,
    WAVE_START_Z: -11.8,
    FAR_Z: -15.5,
    FLIGHT_Y: 0.95
};

export const PLAYER = {
    RADIUS: 0.72,
    MAX_SHIELD: 100,
    START_LIVES: 3,
    BASE_FIRE_COOLDOWN: 0.22,
    AUTO_FIRE_COOLDOWN: 0.095,
    SPEED_KEYBOARD: 11.2,
    SHIELD_REGEN_DELAY: 5.0
};

export const WEAPONS = {
    KNIFE_SPEED: 25.0,
    PIERCE_SPEED: 28.0,
    KNIFE_RADIUS: 0.28,
    PIERCE_RADIUS: 0.56,
    LASER_HALF_WIDTH: 0.42,
    LASER_DPS_REGULAR: 8.8,
    LASER_DPS_BOSS: 11.5,
    MAX_PIERCE_ACTIVE: 8
};

export const ENEMIES = {
    GRENADE_SPEED: 7.4,
    GRENADE_DAMAGE: 16,
    BOSS_SHOT_DAMAGE: 22,
    PUMPKIN_RADIUS: 0.62,
    MINIBOSS_HP: 8,
    REGULAR_HP: 3
};

export const POWERUP_INFO = {
    laser: {
        id: 'laser',
        label: 'LASER',
        short: 'LZR',
        color: 0x00f0ff,
        css: '#00f0ff',
        duration: 10
    },
    clone: {
        id: 'clone',
        label: 'CLONES',
        short: 'CLN',
        color: 0xb66bff,
        css: '#b66bff',
        duration: 18
    },
    shield: {
        id: 'shield',
        label: 'SHIELD',
        short: 'SHD',
        color: 0x35ff7a,
        css: '#35ff7a',
        duration: 0
    },
    autoshoot: {
        id: 'autoshoot',
        label: 'RAPID',
        short: 'AUTO',
        color: 0xffb72b,
        css: '#ffb72b',
        duration: 10
    },
    pierce: {
        id: 'pierce',
        label: 'PIERCE',
        short: 'PRC',
        color: 0x62fff2,
        css: '#62fff2',
        duration: 8.5
    }
};

export const POWERUP_TYPES = ['laser', 'clone', 'shield', 'autoshoot', 'pierce'];

export const BOSS_ROSTER = [
    {
        id: 'king',
        name: 'THE PUMPKIN KING',
        subtitle: 'Lord of the Harvest Patch',
        color: 0xff5a14,
        accent: 0xffd23f,
        glow: 0xffaa00,
        faceStyle: 1,
        baseHp: 62,
        scale: 2.25,
        speed: 2.3,
        fireInterval: 1.55,
        pattern: 'king',
        musicTheme: 0
    },
    {
        id: 'librarian',
        name: 'PUMPKIN LIBRARIAN',
        subtitle: 'Keeper of Forbidden Gourds',
        color: 0xf4c827,
        accent: 0x58c7ff,
        glow: 0xffe46b,
        faceStyle: 2,
        baseHp: 88,
        scale: 2.45,
        speed: 2.7,
        fireInterval: 1.35,
        pattern: 'librarian',
        musicTheme: 1
    },
    {
        id: 'pumpula',
        name: 'COUNT PUMPULA',
        subtitle: 'Master of Midnight Mist',
        color: 0x7c22d6,
        accent: 0xff2b6d,
        glow: 0xd65cff,
        faceStyle: 1,
        baseHp: 112,
        scale: 2.55,
        speed: 3.05,
        fireInterval: 1.2,
        pattern: 'pumpula',
        musicTheme: 2
    },
    {
        id: 'cyber',
        name: 'CYBER PUMPKIN',
        subtitle: 'Neon Harvest Automaton',
        color: 0x16d98a,
        accent: 0xff2ec4,
        glow: 0x4dffba,
        faceStyle: 0,
        baseHp: 136,
        scale: 2.65,
        speed: 3.3,
        fireInterval: 1.1,
        pattern: 'cyber',
        musicTheme: 3
    }
];

export const STORAGE_KEYS = {
    BEST_SCORE: 'pumpkinInvaders3D_bestScore_v1',
    MUTED: 'pumpkinInvaders3D_muted_v1'
};
