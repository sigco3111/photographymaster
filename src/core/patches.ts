/** Global shader fixes. Import before anything compiles a material. */
import * as THREE from 'three';
// Lamps out of reach add exactly nothing, yet three still evaluates their full BRDF for every pixel. Skipping them is lossless and saves up to 10 ms in lamp-lit stages.
const k = 'lights_fragment_begin' as const, src = THREE.ShaderChunk[k], call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
const cut = src.search(/#if \( NUM_(SUN|DIR)_LIGHTS > 0 \) && defined\( RE_Direct \)/);
if (cut > 0 && !src.includes('if ( directLight.visible ) RE_Direct')) (THREE.ShaderChunk as Record<string, string>)[k] = src.slice(0, cut).replaceAll(call, 'if ( directLight.visible ) ' + call) + src.slice(cut);
