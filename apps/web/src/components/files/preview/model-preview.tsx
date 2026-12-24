import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { PreviewStatus } from "./preview-status";

async function parseModel(
	name: string,
	buffer: ArrayBuffer,
): Promise<THREE.Object3D> {
	const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
	const material = () => new THREE.MeshStandardMaterial({ color: 0x9aa4b2 });
	if (ext === "stl") {
		return new THREE.Mesh(new STLLoader().parse(buffer), material());
	}
	if (ext === "obj") {
		return new OBJLoader().parse(new TextDecoder().decode(buffer));
	}
	const manager = new THREE.LoadingManager();
	// A model may name external textures; do not let an upload make requests.
	manager.setURLModifier((url) =>
		/^(data|blob):/i.test(url) ? url : "data:,",
	);
	const gltf = await new GLTFLoader(manager).parseAsync(buffer, "");
	return gltf.scene;
}

export default function ModelPreview({
	name,
	buffer,
}: {
	name: string;
	buffer: ArrayBuffer;
}) {
	const host = useRef<HTMLDivElement>(null);
	const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

	useEffect(() => {
		const element = host.current;
		if (!element) return;
		let disposed = false;
		let cleanup = () => {};
		setState("loading");
		parseModel(name, buffer)
			.then((model) => {
				if (disposed) return;
				const renderer = new THREE.WebGLRenderer({ antialias: true });
				const scene = new THREE.Scene();
				scene.background = new THREE.Color(0x1f2430);
				const box = new THREE.Box3().setFromObject(model);
				const size = box.getSize(new THREE.Vector3()).length() || 1;
				model.position.sub(box.getCenter(new THREE.Vector3()));
				scene.add(model, new THREE.HemisphereLight(0xffffff, 0x444444, 3));
				const camera = new THREE.PerspectiveCamera(
					45,
					1,
					size / 100,
					size * 10,
				);
				camera.position.set(size * 0.6, size * 0.5, size);
				const controls = new OrbitControls(camera, renderer.domElement);
				const resize = () => {
					const { clientWidth: w, clientHeight: h } = element;
					renderer.setSize(w, h);
					camera.aspect = w / (h || 1);
					camera.updateProjectionMatrix();
				};
				const observer = new ResizeObserver(resize);
				observer.observe(element);
				element.append(renderer.domElement);
				resize();
				renderer.setAnimationLoop(() => renderer.render(scene, camera));
				setState("ready");
				cleanup = () => {
					observer.disconnect();
					renderer.setAnimationLoop(null);
					controls.dispose();
					renderer.dispose();
					renderer.domElement.remove();
				};
			})
			.catch(() => !disposed && setState("failed"));
		return () => {
			disposed = true;
			cleanup();
		};
	}, [name, buffer]);

	return (
		<div className="relative h-full w-full">
			<div ref={host} className="h-full w-full" />
			{state !== "ready" && (
				<div className="absolute inset-0">
					<PreviewStatus failed={state === "failed"} />
				</div>
			)}
		</div>
	);
}
