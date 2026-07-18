// メダルの定義と高精細モデリング管理（スペード＆スタッドエンブレム彫刻）
class CoinManager {
    constructor() {
        this.baseRadius = 0.28;
        this.baseThickness = 0.08;
        
        // 特殊効果メダル用を含んだ各種リッチマテリアルの定義
        this.materials = {
            gold: new THREE.MeshStandardMaterial({
                color: 0xd6a53a,
                metalness: 0.98,
                roughness: 0.12,
                clearcoat: 0.8,
                clearcoatRoughness: 0.05,
                envMapIntensity: 2.0
            }),
            red: new THREE.MeshStandardMaterial({
                color: 0x9d2433,
                metalness: 0.85,
                roughness: 0.15,
                clearcoat: 0.7,
                clearcoatRoughness: 0.05
            }),
            green: new THREE.MeshStandardMaterial({
                color: 0x2f8f62,
                metalness: 0.85,
                roughness: 0.15,
                clearcoat: 0.7,
                clearcoatRoughness: 0.05
            }),
            blue: new THREE.MeshStandardMaterial({
                color: 0x315f7d,
                metalness: 0.85,
                roughness: 0.15,
                clearcoat: 0.7,
                clearcoatRoughness: 0.05
            })
        };

        this.coinGeom = this.createCoinGeometry();
    }

    createCoinGeometry() {
        const geometries = [];
        const matrix = new THREE.Matrix4();
        const quaternion = new THREE.Quaternion();
        const position = new THREE.Vector3();
        const scale = new THREE.Vector3(1, 1, 1);

        // ジオメトリに位置・回転・スケールを適用して配列に追加するヘルパー関数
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

        // 1. コインメインボディ
        const bodyGeom = new THREE.CylinderGeometry(this.baseRadius, this.baseRadius, this.baseThickness, 24);
        addGeom(bodyGeom, new THREE.Vector3(0, 0, 0));

        // 2. 表裏の高級リム（縁）
        const rimGeom = new THREE.TorusGeometry(this.baseRadius - 0.02, 0.016, 8, 24);
        addGeom(rimGeom, new THREE.Vector3(0, this.baseThickness / 2, 0), Math.PI / 2, 0, 0);
        addGeom(rimGeom, new THREE.Vector3(0, -this.baseThickness / 2, 0), Math.PI / 2, 0, 0);

        // --- コイン中央 of 立体エンブレム ---
        const lobeGeom = new THREE.SphereGeometry(0.04, 8, 8);
        const coneGeom = new THREE.ConeGeometry(0.06, 0.1, 8);
        const stemGeom = new THREE.ConeGeometry(0.03, 0.08, 8);

        const buildSpade = (yOffset, rotXBase) => {
            addGeom(lobeGeom, new THREE.Vector3(-0.03, yOffset, 0.01), rotXBase, 0, 0, new THREE.Vector3(1, 0.2, 1));
            addGeom(lobeGeom, new THREE.Vector3(0.03, yOffset, 0.01), rotXBase, 0, 0, new THREE.Vector3(1, 0.2, 1));
            addGeom(coneGeom, new THREE.Vector3(0, yOffset, -0.04), rotXBase - Math.PI / 2, 0, 0, new THREE.Vector3(1, 0.2, 1));
            addGeom(stemGeom, new THREE.Vector3(0, yOffset, 0.06), rotXBase + Math.PI / 2, 0, 0, new THREE.Vector3(1.2, 0.2, 1));
        };

        buildSpade(this.baseThickness / 2 + 0.002, 0);
        buildSpade(-(this.baseThickness / 2 + 0.002), Math.PI);

        // 3. リム周りのカジノ風ジュエルスタッド
        const studGeom = new THREE.ConeGeometry(0.015, 0.015, 4);
        for (let i = 0; i < 12; i++) {
            const angle = (i / 12) * Math.PI * 2;
            const rx = Math.cos(angle) * (this.baseRadius - 0.06);
            const rz = Math.sin(angle) * (this.baseRadius - 0.06);

            addGeom(studGeom, new THREE.Vector3(rx, this.baseThickness / 2 + 0.003, rz), Math.PI / 2, 0, 0);
            addGeom(studGeom, new THREE.Vector3(rx, -(this.baseThickness / 2 + 0.003), rz), -Math.PI / 2, 0, 0);
        }

        const mergedGeom = THREE.BufferGeometryUtils.mergeBufferGeometries(geometries);
        return mergedGeom;
    }

    createInstance(type = 'gold', isGiant = false) {
        const material = this.materials[type] || this.materials.gold;
        const mesh = new THREE.Mesh(this.coinGeom, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        
        if (isGiant) {
            mesh.scale.set(3, 3, 3);
        }
        return mesh;
    }
}
