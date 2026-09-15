// Avatar3D.tsx
import { useRef, useEffect } from 'react';
import * as THREE from 'three';

const Avatar3D = () => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    avatar: THREE.Group;
    animId?: number;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Scene setup
    const scene = new THREE.Scene();
    const width = container.clientWidth || 300;
    const height = container.clientHeight || 300;
    const aspect = width / (height || 1);

    const camera = new THREE.PerspectiveCamera(70, aspect, 0.1, 1000);
    camera.position.set(0, 1, 3);
    camera.lookAt(0, 0.8, 0);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2));
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';

    container.appendChild(renderer.domElement);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.2);
    directionalLight.position.set(5, 5, 5);
    scene.add(directionalLight);

    // Blue accent light
    const blueLight = new THREE.PointLight(0x3b82f6, 1.5, 10);
    blueLight.position.set(-2, 2, 2);
    scene.add(blueLight);

    // Purple accent light
    const purpleLight = new THREE.PointLight(0xa855f7, 1.5, 10);
    purpleLight.position.set(2, 2, 2);
    scene.add(purpleLight);

    // Create avatar group
    const avatarGroup = new THREE.Group();

    // Head
    const headGeometry = new THREE.SphereGeometry(0.4, 32, 32);
    const headMaterial = new THREE.MeshStandardMaterial({
      color: 0xffdbb3,
      roughness: 0.3,
      metalness: 0.1,
    });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 1.2;
    avatarGroup.add(head);

    // Body
    const bodyGeometry = new THREE.CylinderGeometry(0.3, 0.4, 1, 16);
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x4f46e5,
      roughness: 0.4,
      metalness: 0.2,
    });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 0.3;
    avatarGroup.add(body);

    // Arms
    const armGeometry = new THREE.CylinderGeometry(0.1, 0.1, 0.8, 16);
    const armMaterial = new THREE.MeshStandardMaterial({
      color: 0xffdbb3,
      roughness: 0.3,
    });

    const leftArm = new THREE.Mesh(armGeometry, armMaterial);
    leftArm.position.set(-0.5, 0.3, 0);
    leftArm.rotation.z = 0.3;
    avatarGroup.add(leftArm);

    const rightArm = new THREE.Mesh(armGeometry, armMaterial);
    rightArm.position.set(0.5, 0.3, 0);
    rightArm.rotation.z = -0.3;
    avatarGroup.add(rightArm);

    // Eyes
    const eyeGeometry = new THREE.SphereGeometry(0.05, 16, 16);
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    leftEye.position.set(-0.12, 1.28, 0.36);
    avatarGroup.add(leftEye);

    const rightEye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    rightEye.position.set(0.12, 1.28, 0.36);
    avatarGroup.add(rightEye);

    scene.add(avatarGroup);

    // Store references
    sceneRef.current = {
      scene,
      camera,
      renderer,
      avatar: avatarGroup,
    };

    // Animation variables
    let time = 0;
    let mouseX = 0;
    let mouseY = 0;

    // Pointer interaction (handles both mouse and touch)
    const handlePointerMove = (clientX: number, clientY: number) => {
      const rect = container.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        mouseX = ((clientX - rect.left) / rect.width) * 2 - 1;
        mouseY = -((clientY - rect.top) / rect.height) * 2 + 1;
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      handlePointerMove(e.clientX, e.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: true });

    // Animation loop
    const animate = () => {
      time += 0.015;

      if (sceneRef.current) {
        // Slow rotation & responsive tracking
        sceneRef.current.avatar.rotation.y = THREE.MathUtils.lerp(
          sceneRef.current.avatar.rotation.y,
          mouseX * 0.4 + Math.sin(time * 0.8) * 0.08,
          0.05
        );
        sceneRef.current.avatar.rotation.x = THREE.MathUtils.lerp(
          sceneRef.current.avatar.rotation.x,
          mouseY * 0.25,
          0.05
        );

        // Subtle breathing animation
        sceneRef.current.avatar.scale.y = 1 + Math.sin(time * 2) * 0.02;
        sceneRef.current.avatar.position.y = Math.sin(time * 1.5) * 0.02;

        renderer.render(scene, camera);
      }

      const animId = requestAnimationFrame(animate);
      if (sceneRef.current) {
        sceneRef.current.animId = animId;
      }
    };

    animate();

    // Container-based exact pixel dimension resize handler
    const updateSize = () => {
      if (!container || !sceneRef.current) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;

      sceneRef.current.camera.aspect = w / h;
      sceneRef.current.camera.updateProjectionMatrix();
      sceneRef.current.renderer.setPixelRatio(
        Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2)
      );
      sceneRef.current.renderer.setSize(w, h, false);
    };

    // ResizeObserver for reliable container resizing
    const resizeObserver = new ResizeObserver(() => {
      updateSize();
    });
    resizeObserver.observe(container);

    window.addEventListener('resize', updateSize, { passive: true });

    // Cleanup
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      container.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', updateSize);
      resizeObserver.disconnect();

      if (sceneRef.current?.animId) {
        cancelAnimationFrame(sceneRef.current.animId);
      }

      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }

      // Dispose geometries and materials
      headGeometry.dispose();
      headMaterial.dispose();
      bodyGeometry.dispose();
      bodyMaterial.dispose();
      armGeometry.dispose();
      armMaterial.dispose();
      eyeGeometry.dispose();
      eyeMaterial.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="w-full h-full block relative overflow-hidden"
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  );
};

export default Avatar3D;


