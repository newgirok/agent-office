/**
 * 가구 — `office-props.ts`의 배치를 실제 모델로. 두 번 이상 쓰는 모델은 하위 Mesh마다
 * `InstancedMesh` 하나(인스턴스 행렬 = 위치·회전·맞춤 배율), 한 번만 쓰는 모델은 재질별로
 * 합친다(`mergeGeometries` — 속성이 안 맞는 조각은 따로). 그래서 그리기 호출이 모델·재질
 * 수만큼으로 묶인다. 모델이 없는 prop은 건너뛴다(Review Focus 1 — 던지지 않는다).
 *
 * Kenney GLB 재질은 `KHR_materials_unlit`(빛을 안 받는 `MeshBasicMaterial`)이라 같은 색·map의
 * `MeshStandardMaterial`로 바꿔 빛·그림자를 받게 한다. 색은 90년대 팔레트로 다시 칠한다
 * (`furniture-palette.ts`). 같은 이름·색·map이면 한 재질을 같이 쓴다. 코드 도형 prop(문짝
 * 책상·칸막이 등)은 `retro-build.ts`가 그리므로 여기서는 건너뛴다.
 */

import {
  Box3,
  type BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TILE } from "../render/office-layout.ts";
import { worldOf } from "../render/view-fit.ts";
import { type FurnitureModel, isFurnitureModel } from "./asset-manifest.ts";
import { repaintOf } from "./furniture-palette.ts";
import { facingYaw, type Prop } from "./office-props.ts";

interface Part {
  readonly geometry: BufferGeometry;
  readonly material: Material | Material[];
  /** 모델 뿌리 기준 조각 행렬. */
  readonly matrix: Matrix4;
}

interface Template {
  readonly parts: readonly Part[];
  readonly box: Box3;
}

function isMesh(
  object: Object3D,
): object is Mesh<BufferGeometry, Material | Material[]> {
  return object instanceof Mesh;
}

function templateOf(root: Object3D): Template {
  root.updateMatrixWorld(true);
  const parts: Part[] = [];
  root.traverse((object) => {
    if (isMesh(object)) {
      parts.push({
        geometry: object.geometry,
        material: object.material,
        matrix: object.matrixWorld.clone(),
      });
    }
  });
  return { parts, box: new Box3().setFromObject(root) };
}

const Y_AXIS = new Vector3(0, 1, 0);

/** 모델을 발자국에 균등 배율(긴 쪽)로 맞춰 `at` 가운데·`elevation` 높이에 놓는 행렬. */
function placement(prop: Prop, box: Box3): Matrix4 {
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const modelLong = Math.max(size.x, size.z);
  const footLong = Math.max(prop.footprint.width, prop.footprint.depth) / TILE;
  const scale = modelLong > 0 ? footLong / modelLong : 1;
  const at = worldOf(prop.at, prop.elevation);
  const toOrigin = new Matrix4().makeTranslation(
    -center.x,
    -box.min.y,
    -center.z,
  );
  return new Matrix4()
    .compose(
      new Vector3(at.x, at.y, at.z),
      new Quaternion().setFromAxisAngle(Y_AXIS, facingYaw(prop.facing)),
      new Vector3(scale, scale, scale),
    )
    .multiply(toOrigin);
}

/** 원래 색 — 다시 칠할 색이 있으면 그 색. */
function colorOf(source: Material, model: FurnitureModel): Color {
  const repaint = repaintOf(model, source.name);
  if (repaint !== null) return new Color(repaint);
  return source instanceof MeshBasicMaterial ||
    source instanceof MeshStandardMaterial
    ? source.color.clone()
    : new Color("#ffffff");
}

/** 키트 재질 이름별 거칠기(시제품 값) — 금속은 조금 매끈, 유리는 은은히 빛난다. */
function lit(source: Material, color: Color): MeshStandardMaterial {
  const map =
    source instanceof MeshBasicMaterial ||
    source instanceof MeshStandardMaterial
      ? source.map
      : null;
  const material = new MeshStandardMaterial({
    name: source.name,
    color,
    map,
    roughness: 0.82,
    metalness: 0,
  });
  if (source.name.startsWith("metal")) {
    material.roughness = 0.5;
    material.metalness = 0.15;
  }
  if (source.name === "glass") {
    material.roughness = 0.2;
    material.emissive.set("#9fd8f0");
    material.emissiveIntensity = 0.55;
  }
  return material;
}

function keyOf(source: Material, color: Color): string {
  const hasMap =
    source instanceof MeshBasicMaterial ||
    source instanceof MeshStandardMaterial;
  const map = hasMap ? (source.map?.uuid ?? "") : "";
  return `${source.name}|${color.getHexString()}|${map}`;
}

/** 속성 이름·색인 유무가 같아야 합칠 수 있다. */
function signatureOf(geometry: BufferGeometry): string {
  const names = Object.keys(geometry.attributes).sort().join(",");
  return `${names}|${geometry.index === null ? "-" : "i"}`;
}

export function buildFurniture(
  models: ReadonlyMap<FurnitureModel, Object3D>,
  props: readonly Prop[],
): { readonly group: Group; dispose(): void } {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials = new Map<string, MeshStandardMaterial>();
  const instanced: InstancedMesh[] = [];
  const convert = (
    source: Material,
    model: FurnitureModel,
  ): MeshStandardMaterial => {
    const color = colorOf(source, model);
    const key = keyOf(source, color);
    const found = materials.get(key);
    if (found !== undefined) return found;
    const made = lit(source, color);
    materials.set(key, made);
    return made;
  };
  const convertAll = (m: Material | Material[], model: FurnitureModel) =>
    Array.isArray(m) ? m.map((one) => convert(one, model)) : convert(m, model);
  const addMesh = (mesh: Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  const byModel = new Map<FurnitureModel, Prop[]>();
  for (const prop of props) {
    const { model } = prop;
    if (!isFurnitureModel(model)) continue;
    const list = byModel.get(model) ?? [];
    list.push(prop);
    byModel.set(model, list);
  }

  // 한 번만 쓰는 모델의 조각 — 재질 → 속성 모양 → 월드로 옮긴 geometry.
  const singles = new Map<
    MeshStandardMaterial,
    Map<string, BufferGeometry[]>
  >();
  for (const [model, list] of byModel) {
    const root = models.get(model);
    if (root === undefined) continue;
    const { parts, box } = templateOf(root);
    const placed = list.map((prop) => placement(prop, box));
    for (const part of parts) {
      const material = convertAll(part.material, model);
      if (list.length > 1 || Array.isArray(material)) {
        const geometry = part.geometry.clone();
        geometries.push(geometry);
        const mesh = new InstancedMesh(geometry, material, list.length);
        placed.forEach((matrix, i) => {
          mesh.setMatrixAt(i, matrix.clone().multiply(part.matrix));
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        instanced.push(mesh);
        addMesh(mesh);
        continue;
      }
      const matrix = (placed[0] ?? new Matrix4()).clone().multiply(part.matrix);
      const geometry = part.geometry.clone().applyMatrix4(matrix);
      const shapes =
        singles.get(material) ?? new Map<string, BufferGeometry[]>();
      singles.set(material, shapes);
      const key = signatureOf(geometry);
      const same = shapes.get(key) ?? [];
      same.push(geometry);
      shapes.set(key, same);
    }
  }

  for (const [material, shapes] of singles) {
    for (const pieces of shapes.values()) {
      const merged = pieces.length > 1 ? mergeGeometries(pieces) : null;
      if (merged === null) {
        // 하나뿐이거나 합칠 수 없으면 조각 그대로.
        geometries.push(...pieces);
        for (const piece of pieces) addMesh(new Mesh(piece, material));
        continue;
      }
      for (const piece of pieces) piece.dispose();
      geometries.push(merged);
      addMesh(new Mesh(merged, material));
    }
  }

  return {
    group,
    dispose() {
      for (const mesh of instanced) mesh.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials.values()) material.dispose();
      group.clear();
    },
  };
}
