// 日本のゲーセン風ネオン・サイバー／ファンタジー大型プッシャー筐体モデル
function createRichCabinet(scene, panelTexture = null) {
    const cabinetGroup = new THREE.Group();

    // テーブル寸法（物理演算座標と完全一致）
    const tLength = 6.5;
    const tWidthBack = 4.0;
    const tWidthFront = 5.2;
    const tHeight = 0.5;

    const splitZ = -1.2;
    const zHalf = tLength / 2; // 3.25
    const lenUpper = Math.abs(-zHalf - splitZ); // 2.05
    const lenLower = Math.abs(zHalf - splitZ);  // 4.45

    // 共有マテリアル定義（clearcoat等を抑え軽量化）
    const tableMat = new THREE.MeshStandardMaterial({
        color: 0x0d1330,
        roughness: 0.45,
        metalness: 0.35
    });

    const chromeMat = new THREE.MeshStandardMaterial({
        color: 0x1e2547,
        metalness: 0.85,
        roughness: 0.2
    });

    const goldMat = new THREE.MeshStandardMaterial({
        color: 0xf0c24b,
        metalness: 0.9,
        roughness: 0.18
    });

    const darkGlassMat = new THREE.MeshStandardMaterial({
        color: 0x090d1f,
        metalness: 0.75,
        roughness: 0.15
    });

    const neonCyanMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const neonMagentaMat = new THREE.MeshBasicMaterial({ color: 0xff2aa5 });
    const neonGoldMat = new THREE.MeshBasicMaterial({ color: 0xffd859 });

    // 1. 上段テーブル（平行長方形：幅 4.0）
    const upperGeo = new THREE.BoxGeometry(tWidthBack, tHeight, lenUpper);
    const upperTable = new THREE.Mesh(upperGeo, tableMat);
    upperTable.position.set(0, -tHeight / 2, -zHalf + lenUpper / 2);
    upperTable.receiveShadow = true;
    cabinetGroup.add(upperTable);

    // 2. 下段テーブル（台形：奥幅 4.0, 手前幅 5.2）
    const lowerGeo = new THREE.BufferGeometry();
    const xHalfBack = tWidthBack / 2;
    const xHalfFront = tWidthFront / 2;

    const vertices = new Float32Array([
        // 底面 (Y = -tHeight)
        -xHalfBack, -tHeight, splitZ,
         xHalfBack, -tHeight, splitZ,
         xHalfFront, -tHeight, zHalf,
        -xHalfFront, -tHeight, zHalf,

        // 上面 (Y = 0)
        -xHalfBack, 0, splitZ,
         xHalfBack, 0, splitZ,
         xHalfFront, 0, zHalf,
        -xHalfFront, 0, zHalf
    ]);

    const indices = [
        4, 6, 5,  4, 7, 6,
        0, 1, 2,  0, 2, 3,
        7, 2, 6,  7, 3, 2,
        4, 5, 1,  4, 1, 0,
        4, 3, 7,  4, 0, 3,
        5, 6, 2,  5, 2, 1
    ];

    lowerGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    lowerGeo.setIndex(indices);
    lowerGeo.computeVertexNormals();

    const lowerTable = new THREE.Mesh(lowerGeo, tableMat);
    lowerTable.receiveShadow = true;
    cabinetGroup.add(lowerTable);

    // 下段テーブル表面のサイバー魔法陣グリッドライン（薄板で軽量装飾）
    const deckLineMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.25
    });
    for (let i = -1; i <= 1; i++) {
        const guideLine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, lenLower - 0.3), deckLineMat);
        guideLine.position.set(i * 1.15, 0.004, splitZ + lenLower / 2);
        guideLine.rotation.y = i * 0.08;
        cabinetGroup.add(guideLine);
    }

    const deckRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.02, 32), deckLineMat);
    deckRing.rotation.x = -Math.PI / 2;
    deckRing.position.set(0, 0.005, 1.45);
    cabinetGroup.add(deckRing);

    // 斜めエッジのトリム＆ネオンライン
    const rimThickness = 0.06;
    const rimWidth = 0.12;
    const angle = Math.atan(((tWidthFront - tWidthBack) / 2) / lenLower);
    const leftRimX = -(tWidthBack + tWidthFront) / 4;
    const rightRimX = (tWidthBack + tWidthFront) / 4;

    const leftRim = new THREE.Mesh(new THREE.BoxGeometry(rimWidth, rimThickness, lenLower), chromeMat);
    leftRim.position.set(leftRimX, 0.01, splitZ + lenLower / 2);
    leftRim.rotation.y = -angle;
    cabinetGroup.add(leftRim);

    const rightRim = leftRim.clone();
    rightRim.position.x = rightRimX;
    rightRim.rotation.y = angle;
    cabinetGroup.add(rightRim);

    const frontRim = new THREE.Mesh(new THREE.BoxGeometry(tWidthFront + 0.14, rimThickness, rimWidth), goldMat);
    frontRim.position.set(0, 0.01, zHalf);
    cabinetGroup.add(frontRim);

    const neonLineGeo = new THREE.BoxGeometry(0.045, 0.045, lenLower);
    const neonLeft = new THREE.Mesh(neonLineGeo, neonCyanMat);
    neonLeft.position.set(leftRimX, 0.03, splitZ + lenLower / 2);
    neonLeft.rotation.y = -angle;
    cabinetGroup.add(neonLeft);

    const neonRight = new THREE.Mesh(neonLineGeo, neonMagentaMat);
    neonRight.position.set(rightRimX, 0.03, splitZ + lenLower / 2);
    neonRight.rotation.y = angle;
    cabinetGroup.add(neonRight);

    // 3. 筐体サイド外枠（大型アーケード機らしいウイングフレーム）
    const outerFrameWidth = 0.48;
    const leftOuterX = -(tWidthBack + tWidthFront) / 4 - 0.34;
    const rightOuterX = (tWidthBack + tWidthFront) / 4 + 0.34;

    const leftOuter = new THREE.Mesh(new THREE.BoxGeometry(outerFrameWidth, 2.5, tLength), chromeMat);
    leftOuter.position.set(leftOuterX, 0.75, 0);
    leftOuter.rotation.y = -angle;
    leftOuter.castShadow = true;
    leftOuter.receiveShadow = true;
    cabinetGroup.add(leftOuter);

    const rightOuter = new THREE.Mesh(new THREE.BoxGeometry(outerFrameWidth, 2.5, tLength), chromeMat);
    rightOuter.position.set(rightOuterX, 0.75, 0);
    rightOuter.rotation.y = angle;
    rightOuter.castShadow = true;
    rightOuter.receiveShadow = true;
    cabinetGroup.add(rightOuter);

    // 左右サイドの縦型ネオンピラー＋クリスタル装飾
    const pillarGeo = new THREE.BoxGeometry(0.1, 2.6, 0.1);
    const leftPillar = new THREE.Mesh(pillarGeo, neonCyanMat);
    leftPillar.position.set(leftOuterX - 0.22, 0.85, zHalf - 0.25);
    leftPillar.rotation.y = -angle;
    cabinetGroup.add(leftPillar);

    const rightPillar = new THREE.Mesh(pillarGeo, neonMagentaMat);
    rightPillar.position.set(rightOuterX + 0.22, 0.85, zHalf - 0.25);
    rightPillar.rotation.y = angle;
    cabinetGroup.add(rightPillar);

    // ファンタジー風クリスタル（ローポリ8面体）
    const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);
    const leftCrystalMat = new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x007799,
        metalness: 0.3,
        roughness: 0.1,
        transparent: true,
        opacity: 0.88
    });
    const rightCrystalMat = new THREE.MeshStandardMaterial({
        color: 0xff2aa5,
        emissive: 0x880055,
        metalness: 0.3,
        roughness: 0.1,
        transparent: true,
        opacity: 0.88
    });

    const leftCrystal = new THREE.Mesh(crystalGeo, leftCrystalMat);
    leftCrystal.position.set(leftOuterX - 0.05, 2.35, zHalf - 0.35);
    leftCrystal.scale.set(0.85, 1.45, 0.85);
    cabinetGroup.add(leftCrystal);

    const rightCrystal = new THREE.Mesh(crystalGeo, rightCrystalMat);
    rightCrystal.position.set(rightOuterX + 0.05, 2.35, zHalf - 0.35);
    rightCrystal.scale.set(0.85, 1.45, 0.85);
    cabinetGroup.add(rightCrystal);

    // クリスタル台座リング
    const pedestalGeo = new THREE.CylinderGeometry(0.26, 0.34, 0.16, 8);
    const leftPedestal = new THREE.Mesh(pedestalGeo, goldMat);
    leftPedestal.position.set(leftOuterX - 0.05, 1.98, zHalf - 0.35);
    cabinetGroup.add(leftPedestal);

    const rightPedestal = new THREE.Mesh(pedestalGeo, goldMat);
    rightPedestal.position.set(rightOuterX + 0.05, 1.98, zHalf - 0.35);
    cabinetGroup.add(rightPedestal);

    // 4. 上段プッシャー横のサイドブロック
    const blockLength = lenUpper + 0.25;
    const blockWidth = 0.6;
    const leftBlockX = -tWidthBack / 2 - blockWidth / 2;
    const rightBlockX = tWidthBack / 2 + blockWidth / 2;

    const leftBlock = new THREE.Mesh(new THREE.BoxGeometry(blockWidth, 1.35, blockLength), darkGlassMat);
    leftBlock.position.set(leftBlockX + 0.02, 0.42, -zHalf + blockLength / 2);
    cabinetGroup.add(leftBlock);

    const rightBlock = new THREE.Mesh(new THREE.BoxGeometry(blockWidth, 1.35, blockLength), darkGlassMat);
    rightBlock.position.set(rightBlockX - 0.02, 0.42, -zHalf + blockLength / 2);
    cabinetGroup.add(rightBlock);

    const topNeonGeo = new THREE.BoxGeometry(0.06, 0.06, blockLength);
    const leftTopNeon = new THREE.Mesh(topNeonGeo, neonCyanMat);
    leftTopNeon.position.set(leftBlockX + 0.02, 1.12, -zHalf + blockLength / 2);
    cabinetGroup.add(leftTopNeon);

    const rightTopNeon = new THREE.Mesh(topNeonGeo, neonMagentaMat);
    rightTopNeon.position.set(rightBlockX - 0.02, 1.12, -zHalf + blockLength / 2);
    cabinetGroup.add(rightTopNeon);

    // 5. 奥壁＆大型センターモニター（動的CanvasTexture対応）
    const backWallZ = -2.0;
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack + 0.4, 3.6, 0.3), chromeMat);
    backWall.position.set(0, 2.75, backWallZ);
    backWall.receiveShadow = true;
    cabinetGroup.add(backWall);

    // プッシャー上端ワイパー
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack, 0.08, 0.36), goldMat);
    wiper.position.set(0, 1.04, backWallZ);
    cabinetGroup.add(wiper);

    // 奥壁大型モニタースクリーン
    const screenMat = new THREE.MeshBasicMaterial({
        color: panelTexture ? 0xffffff : 0x0b1536,
        map: panelTexture || null
    });
    const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(tWidthBack - 0.35, 1.75), screenMat);
    screenMesh.position.set(0, 2.35, backWallZ + 0.17);
    cabinetGroup.add(screenMesh);

    // モニター外枠ネオンベゼル
    const bezelTop = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack - 0.2, 0.07, 0.08), neonCyanMat);
    bezelTop.position.set(0, 3.25, backWallZ + 0.18);
    cabinetGroup.add(bezelTop);

    const bezelBottom = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack - 0.2, 0.07, 0.08), neonMagentaMat);
    bezelBottom.position.set(0, 1.45, backWallZ + 0.18);
    cabinetGroup.add(bezelBottom);

    // 6. 上部アーチ型トップマーキー（ゲーセン筐体クラウン）
    const crownBase = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack + 1.4, 0.2, 0.22), chromeMat);
    crownBase.position.set(0, 4.45, backWallZ);
    cabinetGroup.add(crownBase);

    const crownNeonBar = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack + 1.2, 0.08, 0.08), neonGoldMat);
    crownNeonBar.position.set(0, 4.45, backWallZ + 0.12);
    cabinetGroup.add(crownNeonBar);

    const wingGeo = new THREE.BoxGeometry(1.1, 0.55, 0.12);
    const leftWing = new THREE.Mesh(wingGeo, chromeMat);
    leftWing.position.set(-2.35, 4.55, backWallZ + 0.05);
    leftWing.rotation.z = 0.28;
    cabinetGroup.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, chromeMat);
    rightWing.position.set(2.35, 4.55, backWallZ + 0.05);
    rightWing.rotation.z = -0.28;
    cabinetGroup.add(rightWing);

    const centerEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), neonGoldMat);
    centerEmblem.position.set(0, 4.82, backWallZ + 0.1);
    centerEmblem.scale.set(1.2, 0.9, 0.5);
    cabinetGroup.add(centerEmblem);

    // 7. 可動式メダル投入口ノズル（シューターレール＆ノズルユニット）
    const shooterRail = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack - 0.2, 0.08, 0.14), chromeMat);
    shooterRail.position.set(0, 3.88, backWallZ + 0.25);
    cabinetGroup.add(shooterRail);

    const shooterRailNeon = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack - 0.3, 0.03, 0.04), neonCyanMat);
    shooterRailNeon.position.set(0, 3.88, backWallZ + 0.33);
    cabinetGroup.add(shooterRailNeon);

    const shooterNozzle = new THREE.Group();
    shooterNozzle.position.set(0, 3.75, -1.55);

    const nozzleBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.62), chromeMat);
    nozzleBody.position.set(0, 0.1, -0.18);
    shooterNozzle.add(nozzleBody);

    const nozzleTip = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.24, 12), goldMat);
    nozzleTip.position.set(0, -0.05, 0.05);
    nozzleTip.rotation.x = 0.25;
    shooterNozzle.add(nozzleTip);

    const nozzleGlowRing = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 16), neonCyanMat);
    nozzleGlowRing.position.set(0, -0.15, 0.08);
    nozzleGlowRing.rotation.x = Math.PI / 2 + 0.25;
    shooterNozzle.add(nozzleGlowRing);

    cabinetGroup.add(shooterNozzle);

    // 8. 手前の払い出し口トレイ＆LEDチェイス（4共有マテリアルで超軽量アニメーション）
    const frontApron = new THREE.Mesh(new THREE.BoxGeometry(tWidthFront - 0.2, 0.48, 0.18), chromeMat);
    frontApron.position.set(0, -0.28, zHalf + 0.18);
    cabinetGroup.add(frontApron);

    const trayRim = new THREE.Mesh(new THREE.BoxGeometry(tWidthFront + 0.25, 0.1, 0.1), goldMat);
    trayRim.position.set(0, -0.48, zHalf + 0.26);
    cabinetGroup.add(trayRim);

    const frontGlowStrip = new THREE.Mesh(new THREE.BoxGeometry(tWidthFront - 0.4, 0.05, 0.05), neonMagentaMat);
    frontGlowStrip.position.set(0, -0.05, zHalf + 0.27);
    cabinetGroup.add(frontGlowStrip);

    const chaseMaterials = [
        new THREE.MeshBasicMaterial({ color: 0x00f0ff }),
        new THREE.MeshBasicMaterial({ color: 0xff2aa5 }),
        new THREE.MeshBasicMaterial({ color: 0xffd859 }),
        new THREE.MeshBasicMaterial({ color: 0x2a3366 })
    ];

    const ledGeom = new THREE.SphereGeometry(0.065, 8, 8);
    const ledWidth = tWidthFront + 0.05;
    for (let i = 0; i <= 18; i++) {
        const led = new THREE.Mesh(ledGeom, chaseMaterials[i % 4]);
        const lx = -ledWidth / 2 + (ledWidth / 18) * i;
        led.position.set(lx, -0.32, zHalf + 0.28);
        cabinetGroup.add(led);
    }

    // 9. 青メダル効果：格納式ホログラム・サイドガード
    const buildSideGuard = (isRight) => {
        const group = new THREE.Group();

        const barrierGeo = new THREE.BoxGeometry(1.6, 0.62, 3.5);
        const barrierMat = new THREE.MeshStandardMaterial({
            color: 0x00d9ff,
            emissive: 0x005588,
            metalness: 0.4,
            roughness: 0.15,
            transparent: true,
            opacity: 0.58
        });
        const barrierMesh = new THREE.Mesh(barrierGeo, barrierMat);
        group.add(barrierMesh);

        const edgeLineGeo = new THREE.BoxGeometry(0.08, 0.08, 3.54);
        const topEdge = new THREE.Mesh(edgeLineGeo, neonCyanMat);
        topEdge.position.set(isRight ? -0.78 : 0.78, 0.31, 0);
        group.add(topEdge);

        const bottomEdge = new THREE.Mesh(edgeLineGeo, neonCyanMat);
        bottomEdge.position.set(isRight ? -0.78 : 0.78, -0.28, 0);
        group.add(bottomEdge);

        return group;
    };

    const leftSideGuard = buildSideGuard(false);
    leftSideGuard.position.set(-2.8, -2.0, 1.4);
    cabinetGroup.add(leftSideGuard);

    const rightSideGuard = buildSideGuard(true);
    rightSideGuard.position.set(2.8, -2.0, 1.4);
    cabinetGroup.add(rightSideGuard);

    // 外部参照用オブジェクトと軽量アニメーション更新関数
    cabinetGroup.userData.leftSideGuard = leftSideGuard;
    cabinetGroup.userData.rightSideGuard = rightSideGuard;
    cabinetGroup.userData.shooterNozzle = shooterNozzle;
    cabinetGroup.userData.screenMat = screenMat;

    let lastChaseStep = -1;
    const chasePaletteNormal = [0x00f0ff, 0x1c254a, 0xff2aa5, 0x1c254a];
    const chasePaletteFever = [0xffd859, 0xff2aa5, 0x00f0ff, 0xffffff];

    cabinetGroup.userData.updateCabinet = (timeSec, targetXRatio = 0, isFever = false) => {
        // ノズルを目標X位置へ滑らかに追従
        const maxNozzleX = (tWidthBack / 2) - 0.3;
        const targetX = Math.max(-maxNozzleX, Math.min(maxNozzleX, targetXRatio * maxNozzleX));
        shooterNozzle.position.x += (targetX - shooterNozzle.position.x) * 0.25;

        // クリスタルとエンブレムの浮遊回転
        leftCrystal.rotation.y = timeSec * 1.1;
        rightCrystal.rotation.y = -timeSec * 1.1;
        centerEmblem.rotation.y = timeSec * 1.5;

        // 4色共有マテリアルだけ書き換える超軽量LEDチェイス
        const speed = isFever ? 12 : 5;
        const step = Math.floor(timeSec * speed) % 4;
        if (step !== lastChaseStep) {
            lastChaseStep = step;
            const palette = isFever ? chasePaletteFever : chasePaletteNormal;
            for (let i = 0; i < 4; i++) {
                chaseMaterials[i].color.setHex(palette[(i + step) % 4]);
            }
        }
    };

    scene.add(cabinetGroup);
    return cabinetGroup;
}