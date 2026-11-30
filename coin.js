// メダルの高精細・軽量モデリング＆InstancedMesh一括描画管理
class CoinManager {
    constructor() {
        this.baseRadius = 0.28;
        this.baseThickness = 0.08;

        this.types = ['gold', 'red', 'green', 'blue', 'purple'];

        // ネオン・サイバー／ファンタジー風に視認性を高めたマテリアル
        this.materials = {
            gold: new THREE.MeshStandardMaterial({
                color: 0xf5c443,
                emissive: 0x331f00,
                metalness: 0.92,
                roughness: 0.16
            }),
            red: new THREE.MeshStandardMaterial({
                color: 0xff2a55,
                emissive: 0x7a0022,
                metalness: 0.78,
                roughness: 0.18
            }),
            green: new THREE.MeshStandardMaterial({
                color: 0x14ff8c,
                emissive: 0x006633,
                metalness: 0.78,
                roughness: 0.18
            }),
            blue: new THREE.MeshStandardMaterial({
                color: 0x00d9ff,
                emissive: 0x00507a,
                metalness: 0.78,
                roughness: 0.18
            }),
            purple: new THREE.MeshStandardMaterial({
                color: 0xc44dff,
                emissive: 0x55008a,
                metalness: 0.78,
                roughness: 0.18
            })
        };

        this.coinGeom = this.createCoinGeometry();

        // 種類ごとのInstancedMesh上限数
        this.capacities = {
            gold: 450,
            red: 40,
            green: 40,
            blue: 40,
            purple: 40
        };

        this.instancedMeshes = {};
        for (let i = 0; i < this.types.length; i++) {
            const type = this.types[i];
            const mesh = new THREE.InstancedMesh(this.coinGeom, this.materials[type], this.capacities[type]);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;
            mesh.count = 0;
            this.instancedMeshes[type] = mesh;
        }

        // 行列計算用の事前確保オブジェクト（毎フレームのメモリ確保をゼロにする）
        this._matrix = new THREE.Matrix4();
        this._pos = new THREE.Vector3();
        this._quat = new THREE.Quaternion();
        this._euler = new THREE.Euler();
        this._scale = new THREE.Vector3();
        this._counts = { gold: 0, red: 0, green: 0, blue: 0, purple: 0 };
    }

    createCoinGeometry() {
        const geometries = [];
        const matrix = new THREE.Matrix4();
        const quaternion = new THREE.Quaternion();
        const position = new THREE.Vector3();
        const scale = new THREE.Vector3(1, 1, 1);

        const addGeom = (geom, pos, rotX = 0, rotY = 0, rotZ = 0, scl = null) => {
            const clonedGeom = geom.clone();
            position.copy(pos);
            quaternion.setFromEuler(new THREE.Euler(rotX, rotY, rotZ));
            if (scl) {
                scale.copy(scl);
            } else {
                scale.set(1, 1, 1);
            }
            matrix.compose(position, quaternion, scale);
            clonedGeom.applyMatrix4(matrix);
            geometries.push(clonedGeom);
        };

        // 1. コインメインボディ（18分割で見た目を保ちつつ軽量化）
        const bodyGeom = new THREE.CylinderGeometry(this.baseRadius, this.baseRadius, this.baseThickness, 18);
        addGeom(bodyGeom, new THREE.Vector3(0, 0, 0));

        // 2. 表裏リム（縁）
        const rimGeom = new THREE.TorusGeometry(this.baseRadius - 0.02, 0.016, 5, 18);
        addGeom(rimGeom, new THREE.Vector3(0, this.baseThickness / 2, 0), Math.PI / 2, 0, 0);
        addGeom(rimGeom, new THREE.Vector3(0, -this.baseThickness / 2, 0), Math.PI / 2, 0, 0);

        // 3. 中央スペードエンブレム
        const lobeGeom = new THREE.SphereGeometry(0.04, 6, 5);
        const coneGeom = new THREE.ConeGeometry(0.06, 0.1, 6);
        const stemGeom = new THREE.ConeGeometry(0.03, 0.08, 6);

        const buildSpade = (yOffset, rotXBase) => {
            addGeom(lobeGeom, new THREE.Vector3(-0.03, yOffset, 0.01), rotXBase, 0, 0, new THREE.Vector3(1, 0.2, 1));
            addGeom(lobeGeom, new THREE.Vector3(0.03, yOffset, 0.01), rotXBase, 0, 0, new THREE.Vector3(1, 0.2, 1));
            addGeom(coneGeom, new THREE.Vector3(0, yOffset, -0.04), rotXBase - Math.PI / 2, 0, 0, new THREE.Vector3(1, 0.2, 1));
            addGeom(stemGeom, new THREE.Vector3(0, yOffset, 0.06), rotXBase + Math.PI / 2, 0, 0, new THREE.Vector3(1.2, 0.2, 1));
        };

        buildSpade(this.baseThickness / 2 + 0.002, 0);
        buildSpade(-(this.baseThickness / 2 + 0.002), Math.PI);

        // 4. リム周りのジュエルスタッド（8箇所に最適化）
        const studGeom = new THREE.ConeGeometry(0.017, 0.014, 4);
        for (let i = 0; i < 8; i++) {
            const angle = (i / 8) * Math.PI * 2;
            const rx = Math.cos(angle) * (this.baseRadius - 0.06);
            const rz = Math.sin(angle) * (this.baseRadius - 0.06);

            addGeom(studGeom, new THREE.Vector3(rx, this.baseThickness / 2 + 0.003, rz), Math.PI / 2, 0, 0);
            addGeom(studGeom, new THREE.Vector3(rx, -(this.baseThickness / 2 + 0.003), rz), -Math.PI / 2, 0, 0);
        }

        return THREE.BufferGeometryUtils.mergeBufferGeometries(geometries);
    }

    attachToScene(scene) {
        for (let i = 0; i < this.types.length; i++) {
            scene.add(this.instancedMeshes[this.types[i]]);
        }
    }

    syncMedals(medals) {
        for (let i = 0; i < this.types.length; i++) {
            this._counts[this.types[i]] = 0;
        }

        for (let i = 0; i < medals.length; i++) {
            const m = medals[i];
            if (m.isDead) continue;

            const type = this.instancedMeshes[m.type] ? m.type : 'gold';
            const idx = this._counts[type];
            if (idx >= this.capacities[type]) continue;

            const scl = m.isGiant ? 3.0 : 1.0;
            this._pos.set(m.x, m.y, m.z);
            this._euler.set(m.rx, m.ry, m.rz);
            this._quat.setFromEuler(this._euler);
            this._scale.set(scl, scl, scl);
            this._matrix.compose(this._pos, this._quat, this._scale);

            this.instancedMeshes[type].setMatrixAt(idx, this._matrix);
            this._counts[type] = idx + 1;
        }

        for (let i = 0; i < this.types.length; i++) {
            const type = this.types[i];
            const mesh = this.instancedMeshes[type];
            mesh.count = this._counts[type];
            mesh.instanceMatrix.needsUpdate = true;
        }
    }
}