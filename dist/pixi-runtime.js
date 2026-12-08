import { Container, Matrix, MeshSimple, Rectangle, Sprite, Texture } from 'pixi.js';
import { pose } from './engine.js';
import { deformMesh } from './skinning.js';
import { readPack } from './pack.js';
async function fetchAsset(url) {
    const response = await fetch(url);
    if (!response.ok)
        throw new Error('Could not load ' + url + ' (' + response.status + ')');
    return response;
}
export async function loadSeparate(rigUrl, atlasUrl) {
    const url = new URL(rigUrl, document.baseURI);
    const rigResponse = fetchAsset(url);
    const atlasResponse = atlasUrl && fetchAsset(new URL(atlasUrl, document.baseURI));
    const [response, atlas] = await Promise.all([rigResponse, atlasResponse]);
    const rig = readRig(await response.json());
    return createCharacter(rig, await (atlas || await fetchAsset(new URL(rig.image, response.url || url))).blob());
}
export async function loadAnimPack(url) {
    const response = await fetchAsset(url);
    const files = readPack(new Uint8Array(await response.arrayBuffer()));
    const data = files.get('animation.json');
    if (!data)
        throw new Error('Pack is missing animation.json');
    const rig = readRig(JSON.parse(new TextDecoder().decode(data)));
    const image = files.get(rig.image);
    if (!image)
        throw new Error('Pack is missing ' + rig.image);
    return createCharacter(rig, new Blob([Uint8Array.from(image)], { type: 'image/png' }));
}
function readRig(value) {
    if (!value || (value.version !== 1 && value.version !== 2) || typeof value.image !== 'string' ||
        !Array.isArray(value.bones) || !Array.isArray(value.attachments) || !value.animations) {
        throw new Error('Unsupported AnimationTool rig');
    }
    return value;
}
async function createCharacter(rig, image) {
    const setup = pose(rig.bones);
    const bitmap = await createImageBitmap(image);
    const atlas = Texture.from(bitmap);
    const view = new Container();
    const attachments = rig.attachments.map(part => {
        const texture = new Texture({
            source: atlas.source,
            frame: new Rectangle(part.x, part.y, part.width, part.height),
        });
        if (part.mesh) {
            const mesh = new MeshSimple({
                texture,
                vertices: new Float32Array(part.mesh.vertices.flat()),
                uvs: new Float32Array(part.mesh.uvs.flat()),
                indices: new Uint32Array(part.mesh.indices),
            });
            mesh.autoUpdate = false;
            view.addChild(mesh);
            return { display: mesh, part };
        }
        const sprite = new Sprite(texture);
        sprite.anchor.set(0, 0.5);
        view.addChild(sprite);
        return { display: sprite, part };
    });
    const matrix = new Matrix();
    let clip;
    let time = 0;
    let running = false;
    let loop = true;
    function render(matrices) {
        for (const { display, part } of attachments) {
            const transform = matrices.get(part.bone);
            if (!transform)
                throw new Error('Missing attachment bone ' + part.bone);
            if (display instanceof MeshSimple && part.mesh?.skin) {
                const { vertices } = deformMesh(part.mesh, part.bone, matrices);
                vertices.forEach(([x, y], index) => {
                    display.vertices[index * 2] = x;
                    display.vertices[index * 2 + 1] = y;
                });
                display.geometry.getBuffer('aPosition').update();
            }
            else {
                display.setFromMatrix(matrix.set(...transform));
            }
        }
    }
    render(setup);
    return {
        view,
        play(name = rig.activeAnimation ?? 'default', options = {}) {
            const animation = Object.hasOwn(rig.animations, name) ? rig.animations[name] : undefined;
            if (!animation || !Number.isFinite(animation.duration) || animation.duration <= 0) {
                throw new Error('Invalid animation ' + name);
            }
            clip = animation;
            time = 0;
            loop = options.loop ?? true;
            running = true;
            render(pose(rig.bones, clip.tracks, time));
        },
        pause() { running = false; },
        seek(seconds) {
            if (!clip || !Number.isFinite(seconds))
                return;
            time = Math.max(0, Math.min(seconds, clip.duration));
            render(pose(rig.bones, clip.tracks, time));
        },
        update(deltaSeconds) {
            if (!running || !clip || !Number.isFinite(deltaSeconds) || deltaSeconds < 0)
                return;
            time += deltaSeconds;
            if (time >= clip.duration) {
                if (loop)
                    time %= clip.duration;
                else {
                    time = clip.duration;
                    running = false;
                }
            }
            render(pose(rig.bones, clip.tracks, time));
        },
        destroy() {
            view.destroy({ children: true, texture: true });
            atlas.destroy(true);
            bitmap.close();
        },
    };
}
