// One buffered quad per sprite, all sampling the same premultiplied atlas.
export function makeBatch(canvas, paint) {
    const gl = canvas.getContext('webgl2', { antialias:false, depth:false, alpha:true });
    if (!gl) throw Error('WebGL 2 is unavailable. Enable WebGL or open in a recent Safari browser.');

    const program = gl.createProgram();
    function shader(type, source) {
        const part = gl.createShader(type);
        gl.shaderSource(part, source);
        gl.compileShader(part);
        if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
        gl.attachShader(program, part);
    }
    shader(gl.VERTEX_SHADER, `#version 300 es
        layout(location=0) in vec4 box;
        layout(location=1) in vec4 tile;
        layout(location=2) in vec4 style;
        layout(location=3) in vec2 corner;
        uniform vec2 size;
        out vec2 uv;
        out vec3 tint;
        void main() {
            float c = cos(style.x), s = sin(style.x);
            vec2 pos = box.xy + mat2(c,s,-s,c) * ((corner-0.5)*box.zw);
            gl_Position = vec4((pos/size-0.5)*vec2(2.0,-2.0),0.0,1.0);
            uv = tile.xy + tile.zw*corner;
            tint = style.yzw;
        }`);
    shader(gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float;
        uniform sampler2D sheet;
        in vec2 uv;
        in vec3 tint;
        out vec4 color;
        void main() {
            vec4 px = texture(sheet,uv);
            color = vec4(mix(px.rgb,vec3(px.a),tint.y),px.a*(1.0-tint.z))*tint.x;
        }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const size = gl.getUniformLocation(program, 'size');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0, 1,0, 0,1, 1,1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 0, 0);
    const data = new Float32Array(12 * 1200);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16);
        gl.vertexAttribDivisor(i, 1);
    }
    const atlas = document.createElement('canvas');
    const side = atlas.width = atlas.height = 2048;
    const ctx = atlas.getContext('2d');
    const tiles = {};
    let left = 4, top = 4, next = 4;
    paint((name, w, h, draw) => {
        if (left + w + 4 > side) {
            left = 4;
            top = next;
        }
        if (top + h + 4 > side) throw Error('Sprite atlas overflow');
        ctx.save();
        ctx.beginPath();
        ctx.rect(left, top, w, h);
        ctx.clip();
        ctx.translate(left + w / 2, top + h / 2);
        ctx.lineJoin = ctx.lineCap = 'round';
        draw(ctx);
        ctx.restore();
        tiles[name] = [left / side, top / side, w / side, h / side, h / w];
        left += w + 8;
        next = Math.max(next, top + h + 8);
    });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0, 0, 0, 0);

    let n = 0;
    function sprite(name, x, y, w, h, angle = 0, opacity = 1, flash = 0, add = 0) {
        if (n >= data.length || opacity <= 0) return;
        const tile = tiles[name];
        data[n++] = x;
        data[n++] = y;
        data[n++] = w;
        data[n++] = h || Math.abs(w) * tile[4];
        data[n++] = tile[0];
        data[n++] = tile[1];
        data[n++] = tile[2];
        data[n++] = tile[3];
        data[n++] = angle;
        data[n++] = opacity;
        data[n++] = flash;
        data[n++] = add;
    }
    function flush(w, h) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(size, w, h);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n / 12);
        n = 0;
    }
    return { sprite, flush };
}
