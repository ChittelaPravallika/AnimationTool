import { Container, Matrix, Rectangle, Sprite, Texture } from 'pixi.js';
import { pose } from './engine.js';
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
    return createCharacter(rig, await (atlas || await fetchAsset(new URL(rig.image, url))).blob());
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
    if (!value || value.version !== 1 || typeof value.image !== 'string' ||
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
    const sprites = rig.attachments.map(part => {
        const texture = new Texture({
            source: atlas.source,
            frame: new Rectangle(part.x, part.y, part.width, part.height),
        });
        const sprite = new Sprite(texture);
        sprite.anchor.set(0, 0.5);
        view.addChild(sprite);
        return { sprite, bone: part.bone };
    });
    const matrix = new Matrix();
    let clip;
    let time = 0;
    function render(matrices) {
        for (const { sprite, bone } of sprites) {
            const transform = matrices.get(bone);
            if (!transform)
                throw new Error('Missing attachment bone ' + bone);
            sprite.setFromMatrix(matrix.set(...transform));
        }
    }
    render(setup);
    return {
        view,
        play(name = 'default') {
            const animation = rig.animations[name];
            if (!animation || !Number.isFinite(animation.duration) || animation.duration <= 0) {
                throw new Error('Invalid animation ' + name);
            }
            clip = animation;
            time = 0;
            render(pose(rig.bones, clip.tracks, time));
        },
        update(deltaSeconds) {
            if (!clip || !Number.isFinite(deltaSeconds) || deltaSeconds < 0)
                return;
            time = (time + deltaSeconds) % clip.duration;
            render(pose(rig.bones, clip.tracks, time));
        },
        destroy() {
            view.destroy({ children: true, texture: true });
            atlas.destroy(true);
            bitmap.close();
        },
    };
}
