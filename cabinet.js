// カジノベースのリッチな3D筐体モデル生成（2段構造：奥平行上段・手前台形下段・手前穴完全奈落設計）
function createRichCabinet(scene) {
    const cabinetGroup = new THREE.Group();

    // テーブルの寸法設定
    const tLength = 6.5; 
    const tWidthBack = 4.0;  // 奥側の幅（上段はすべてこの幅4.0で固定）
    const tWidthFront = 5.2; // 手前側の幅
    const tHeight = 0.5;     // テーブルの厚み

    // 分割ライン（上段と下段の境界。Z = -1.2 付近でプッシャーの可動域をカバー）
    const splitZ = -1.2;
    const zHalf = tLength / 2; // 3.25

    // 上段の長さと下段の長さ
    const lenUpper = Math.abs(-zHalf - splitZ); // 3.25 - 1.2 = 2.05
    const lenLower = Math.abs(zHalf - splitZ);  // 3.25 + 1.2 = 4.45

    const tableMat = new THREE.MeshStandardMaterial({
        color: 0x123822, 
        roughness: 0.9,
        metalness: 0.05
    });

    // 1. 上段テーブル（完全に平行な長方形：幅 4.0）
    const upperGeo = new THREE.BoxGeometry(tWidthBack, tHeight, lenUpper);
    const upperTable = new THREE.Mesh(upperGeo, tableMat);
    upperTable.position.set(0, -tHeight / 2, -zHalf + lenUpper / 2);
    upperTable.receiveShadow = true;
    upperTable.castShadow = true;
    cabinetGroup.add(upperTable);

    // 2. 下段テーブル（手前に向けてハの字に広がる台形：奥幅 4.0, 手前幅 5.2）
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
        4, 6, 5,  4, 7, 6, // 上面
        0, 1, 2,  0, 2, 3, // 底面
        7, 2, 6,  7, 3, 2, // 前面
        4, 5, 1,  4, 1, 0, // 背面
        4, 3, 7,  4, 0, 3, // 左側面
        5, 6, 2,  5, 2, 1  // 右側面
    ];

    lowerGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    lowerGeo.setIndex(indices);
    lowerGeo.computeVertexNormals();

    const lowerTable = new THREE.Mesh(lowerGeo, tableMat);
    lowerTable.position.set(0, 0, 0);
    lowerTable.receiveShadow = true;
    lowerTable.castShadow = true;
    cabinetGroup.add(lowerTable);

    // 金縁（テーブルを縁取るゴージャスなゴールドインレイ）
    const goldMat = new THREE.MeshStandardMaterial({
        color: 0xd6a53a,
        metalness: 0.95,
        roughness: 0.15,
        clearcoat: 0.5
    });

    const rimThickness = 0.06;
    const rimWidth = 0.12;
    const angle = Math.atan(((tWidthFront - tWidthBack) / 2) / lenLower);

    // 左斜めの金縁（下段テーブルの左エッジ）
    const leftRim = new THREE.Mesh(new THREE.BoxGeometry(rimWidth, rimThickness, lenLower), goldMat);
    const leftRimX = -(tWidthBack + tWidthFront) / 4;
    leftRim.position.set(leftRimX, 0.01, splitZ + lenLower / 2);
    leftRim.rotation.y = -angle;
    cabinetGroup.add(leftRim);

    // 右斜めの金縁（下段テーブルの右エッジ）
    const rightRim = leftRim.clone();
    const rightRimX = (tWidthBack + tWidthFront) / 4;
    rightRim.position.x = rightRimX;
    rightRim.rotation.y = angle;
    cabinetGroup.add(rightRim);

    // 手前の金縁
    const frontRim = new THREE.Mesh(new THREE.BoxGeometry(tWidthFront + 0.12, rimThickness, rimWidth), goldMat);
    frontRim.position.set(0, 0.01, zHalf);
    cabinetGroup.add(frontRim);

    // 3. 筐体の外枠
    const outerFrameWidth = 0.45;
    const frameMat = new THREE.MeshStandardMaterial({
        color: 0xb6852d, 
        metalness: 0.95,
        roughness: 0.08,
        clearcoat: 0.8
    });
    
    // 左外枠
    const leftOuter = new THREE.Mesh(new THREE.BoxGeometry(outerFrameWidth, 2.2, tLength), frameMat);
    const leftOuterX = -(tWidthBack + tWidthFront) / 4 - 0.28; 
    leftOuter.position.set(leftOuterX, 0.6, 0);
    leftOuter.rotation.y = -angle;
    leftOuter.castShadow = true;
    leftOuter.receiveShadow = true;
    cabinetGroup.add(leftOuter);
    
    // 右外枠
    const rightOuter = new THREE.Mesh(new THREE.BoxGeometry(outerFrameWidth, 2.2, tLength), frameMat);
    const rightOuterX = (tWidthBack + tWidthFront) / 4 + 0.28;
    rightOuter.position.set(rightOuterX, 0.6, 0);
    rightOuter.rotation.y = angle;
    rightOuter.castShadow = true;
    rightOuter.receiveShadow = true;
    cabinetGroup.add(rightOuter);

    // 4. プッシャー横のサイドブロック（上段のプッシャー移動域を隙間なく完全に塞ぐ）
    const blockLength = lenUpper + 0.2; 
    const blockWidth = 0.6; 
    const blockMat = new THREE.MeshStandardMaterial({
        color: 0x151515, 
        metalness: 0.8,
        roughness: 0.1,
        clearcoat: 1.0
    });

    // 左サイドブロック
    const leftBlock = new THREE.Mesh(new THREE.BoxGeometry(blockWidth, 1.3, blockLength), blockMat);
    const leftBlockX = -tWidthBack / 2 - blockWidth / 2;
    leftBlock.position.set(leftBlockX + 0.02, 0.4, -zHalf + blockLength / 2);
    leftBlock.castShadow = true;
    cabinetGroup.add(leftBlock);

    // 右サイドブロック
    const rightBlock = new THREE.Mesh(new THREE.BoxGeometry(blockWidth, 1.3, blockLength), blockMat);
    const rightBlockX = tWidthBack / 2 + blockWidth / 2;
    rightBlock.position.set(rightBlockX - 0.02, 0.4, -zHalf + blockLength / 2);
    rightBlock.castShadow = true;
    cabinetGroup.add(rightBlock);

    // サイドブロック上のグリーンネオンライン
    const topNeonGeo = new THREE.BoxGeometry(0.06, 0.06, blockLength);
    const topNeonMat = new THREE.MeshBasicMaterial({ color: 0xd9b45f });
    
    const leftTopNeon = new THREE.Mesh(topNeonGeo, topNeonMat);
    leftTopNeon.position.set(leftBlockX + 0.02, 1.06, -zHalf + blockLength / 2);
    cabinetGroup.add(leftTopNeon);

    const rightTopNeon = new THREE.Mesh(topNeonGeo, topNeonMat);
    rightTopNeon.position.set(rightBlockX - 0.02, 1.06, -zHalf + blockLength / 2);
    cabinetGroup.add(rightTopNeon);

    // 5. 固定された奥壁
    const backWallZ = -2.0; 
    const backWallGeo = new THREE.BoxGeometry(tWidthBack, 3.2, 0.3);
    const backWallMat = new THREE.MeshStandardMaterial({
        color: 0x071b10, 
        metalness: 0.8,
        roughness: 0.15,
        emissive: 0x06120b
    });
    const backWall = new THREE.Mesh(backWallGeo, backWallMat);
    backWall.position.set(0, 2.6, backWallZ); 
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    cabinetGroup.add(backWall);

    // 奥壁の下端（ゴールドワイパー）
    const wiperGeo = new THREE.BoxGeometry(tWidthBack, 0.08, 0.35);
    const wiperMat = new THREE.MeshStandardMaterial({ color: 0xd6a53a, metalness: 0.95, roughness: 0.1 });
    const wiper = new THREE.Mesh(wiperGeo, wiperMat);
    wiper.position.set(0, 1.04, backWallZ);
    cabinetGroup.add(wiper);

    // 高級アクリル装飾パネル
    const mirrorGeo = new THREE.BoxGeometry(tWidthBack - 0.4, 2.2, 0.05);
    const mirrorMat = new THREE.MeshStandardMaterial({
        color: 0x17452c,
        metalness: 0.9,
        roughness: 0.1,
        clearcoat: 1.0,
        emissive: 0x071a10
    });
    const mirrorPanel = new THREE.Mesh(mirrorGeo, mirrorMat);
    mirrorPanel.position.set(0, 2.6, backWallZ + 0.16);
    cabinetGroup.add(mirrorPanel);

    // 6. 手前のゴールドリムガード
    const trayRimGeo = new THREE.BoxGeometry(tWidthFront + 0.2, 0.1, 0.08);
    const trayRim = new THREE.Mesh(trayRimGeo, goldMat);
    trayRim.position.set(0, -0.45, tLength / 2 + 0.15);
    cabinetGroup.add(trayRim);

    // 7. 電飾イルミネーション
    const neonLineGeo = new THREE.BoxGeometry(0.04, 0.04, lenLower);
    
    const neonLeftMat = new THREE.MeshBasicMaterial({ color: 0xf1c76a });
    const neonLeft = new THREE.Mesh(neonLineGeo, neonLeftMat);
    neonLeft.position.set(leftRimX, 0.02, splitZ + lenLower / 2);
    neonLeft.rotation.y = -angle;
    cabinetGroup.add(neonLeft);

    const neonRightMat = new THREE.MeshBasicMaterial({ color: 0x7c1f2e });
    const neonRight = new THREE.Mesh(neonLineGeo, neonRightMat);
    neonRight.position.set(rightRimX, 0.02, splitZ + lenLower / 2);
    neonRight.rotation.y = angle;
    cabinetGroup.add(neonRight);

    // 手前のラグジュアリーLEDドットライン
    const ledGeom = new THREE.SphereGeometry(0.07, 16, 16);
    const ledMatGold = new THREE.MeshBasicMaterial({ color: 0xf2c867 });
    const ledMatGreen = new THREE.MeshBasicMaterial({ color: 0x2f8f62 });
    const ledWidth = tWidthFront + 0.1;
    for (let i = 0; i <= 18; i++) {
        const led = new THREE.Mesh(ledGeom, i % 2 === 0 ? ledMatGold : ledMatGreen);
        const lx = -ledWidth / 2 + (ledWidth / 18) * i;
        led.position.set(lx, -0.45, tLength / 2 - 0.1);
        cabinetGroup.add(led);
    }

    // 豪華柱飾り
    const pillarNeonGeo = new THREE.BoxGeometry(0.08, 2.2, 0.08);
    const pillarNeonMat = new THREE.MeshBasicMaterial({ color: 0xf2c867 });
    
    const leftPillarNeon = new THREE.Mesh(pillarNeonGeo, pillarNeonMat);
    leftPillarNeon.position.set(leftOuterX - 0.2, 0.6, tLength / 2 - 0.2);
    leftPillarNeon.rotation.y = -angle;
    cabinetGroup.add(leftPillarNeon);

    const rightPillarNeon = new THREE.Mesh(pillarNeonGeo, pillarNeonMat);
    rightPillarNeon.position.set(rightOuterX + 0.2, 0.6, tLength / 2 - 0.2);
    rightPillarNeon.rotation.y = angle;
    cabinetGroup.add(rightPillarNeon);

    // 軽量なカジノマーキー装飾
    const marqueeBackMat = new THREE.MeshStandardMaterial({
        color: 0x07140d,
        metalness: 0.55,
        roughness: 0.22,
        emissive: 0x0a1a11
    });
    const marqueeBack = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack + 0.75, 0.7, 0.12), marqueeBackMat);
    marqueeBack.position.set(0, 2.35, backWallZ - 0.08);
    cabinetGroup.add(marqueeBack);

    const marqueeGoldMat = new THREE.MeshBasicMaterial({ color: 0xe0b65d });
    const marqueeTop = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack + 1.0, 0.08, 0.08), marqueeGoldMat);
    marqueeTop.position.set(0, 2.75, backWallZ - 0.16);
    cabinetGroup.add(marqueeTop);

    const marqueeBottom = marqueeTop.clone();
    marqueeBottom.position.y = 1.95;
    cabinetGroup.add(marqueeBottom);

    const jewelGeom = new THREE.SphereGeometry(0.055, 10, 10);
    const jewelMats = [
        new THREE.MeshBasicMaterial({ color: 0xf0c66a }),
        new THREE.MeshBasicMaterial({ color: 0x2f8f62 }),
        new THREE.MeshBasicMaterial({ color: 0x8a2436 })
    ];
    for (let i = 0; i <= 12; i++) {
        const jewel = new THREE.Mesh(jewelGeom, jewelMats[i % jewelMats.length]);
        jewel.position.set(-2.2 + i * (4.4 / 12), 2.35 + (i % 2) * 0.16, backWallZ - 0.18);
        cabinetGroup.add(jewel);
    }

    // 王冠風トップシルエット
    const crownBase = new THREE.Mesh(new THREE.BoxGeometry(tWidthBack + 1.25, 0.16, 0.14), goldMat);
    crownBase.position.set(0, 3.02, backWallZ - 0.1);
    cabinetGroup.add(crownBase);

    const crownPeakGeo = new THREE.ConeGeometry(0.24, 0.58, 4);
    const crownPeakPositions = [-2.15, -1.1, 0, 1.1, 2.15];
    for (let i = 0; i < crownPeakPositions.length; i++) {
        const peak = new THREE.Mesh(crownPeakGeo, goldMat);
        peak.position.set(crownPeakPositions[i], i === 2 ? 3.42 : 3.3, backWallZ - 0.1);
        peak.rotation.y = Math.PI / 4;
        cabinetGroup.add(peak);

        const cap = new THREE.Mesh(jewelGeom, jewelMats[i % jewelMats.length]);
        cap.position.set(crownPeakPositions[i], i === 2 ? 3.73 : 3.6, backWallZ - 0.1);
        cabinetGroup.add(cap);
    }

    // 奥壁に広がる扇形ライト
    const fanRayMat = new THREE.MeshBasicMaterial({
        color: 0xe0b65d,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide
    });
    for (let i = -3; i <= 3; i++) {
        const ray = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.75, 0.03), fanRayMat);
        ray.position.set(i * 0.42, 2.5, backWallZ + 0.2);
        ray.rotation.z = -i * 0.2;
        cabinetGroup.add(ray);
    }

    // 左右の大型メダリオン装飾
    const medallionRingGeo = new THREE.TorusGeometry(0.34, 0.045, 8, 24);
    const medallionFaceGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.05, 24);
    const medallionFaceMat = new THREE.MeshStandardMaterial({
        color: 0x143a27,
        metalness: 0.7,
        roughness: 0.18,
        emissive: 0x07180f
    });
    const medallionXs = [leftOuterX - 0.18, rightOuterX + 0.18];
    for (let i = 0; i < medallionXs.length; i++) {
        const ring = new THREE.Mesh(medallionRingGeo, goldMat);
        ring.position.set(medallionXs[i], 1.72, tLength / 2 - 0.52);
        ring.rotation.x = Math.PI / 2;
        cabinetGroup.add(ring);

        const face = new THREE.Mesh(medallionFaceGeo, medallionFaceMat);
        face.position.set(medallionXs[i], 1.72, tLength / 2 - 0.53);
        face.rotation.x = Math.PI / 2;
        cabinetGroup.add(face);

        const centerJewel = new THREE.Mesh(jewelGeom, jewelMats[(i + 1) % jewelMats.length]);
        centerJewel.position.set(medallionXs[i], 1.72, tLength / 2 - 0.84);
        cabinetGroup.add(centerJewel);
    }

    // 手前の厚みを出すゴールドプレート
    const frontPlateMat = new THREE.MeshStandardMaterial({
        color: 0x5b1420,
        metalness: 0.55,
        roughness: 0.2,
        emissive: 0x160407
    });
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(tWidthFront - 0.45, 0.42, 0.12), frontPlateMat);
    frontPlate.position.set(0, -0.28, tLength / 2 + 0.23);
    cabinetGroup.add(frontPlate);

    const frontPlateTrimTop = new THREE.Mesh(new THREE.BoxGeometry(tWidthFront - 0.18, 0.06, 0.08), goldMat);
    frontPlateTrimTop.position.set(0, -0.03, tLength / 2 + 0.3);
    cabinetGroup.add(frontPlateTrimTop);

    const frontPlateTrimBottom = frontPlateTrimTop.clone();
    frontPlateTrimBottom.position.y = -0.52;
    cabinetGroup.add(frontPlateTrimBottom);

    // ★ 青メダル効果用：サイドガード（可動式の壁）★
    const guardGeo = new THREE.BoxGeometry(1.6, 0.6, 3.5);
    const guardMat = new THREE.MeshStandardMaterial({
        color: 0x214c6b, 
        metalness: 0.9, 
        roughness: 0.1, 
        transparent: true, 
        opacity: 0.8, 
        emissive: 0x082033
    });
    
    const leftSideGuard = new THREE.Mesh(guardGeo, guardMat);
    leftSideGuard.position.set(-2.8, -2.0, 1.4); // 初期状態は床下に隠す
    cabinetGroup.add(leftSideGuard);
    
    const rightSideGuard = new THREE.Mesh(guardGeo, guardMat);
    rightSideGuard.position.set(2.8, -2.0, 1.4);
    cabinetGroup.add(rightSideGuard);

    cabinetGroup.userData.leftSideGuard = leftSideGuard;
    cabinetGroup.userData.rightSideGuard = rightSideGuard;

    scene.add(cabinetGroup);
    return cabinetGroup;
}
