// Personaggi 3D del gioco: caricamento dei modelli e animazioni.
import * as THREE from './lib/three.module.min.js';
import {GLTFLoader} from './lib/GLTFLoader.js';
import {MeshoptDecoder} from './lib/meshopt_decoder.js';

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion(), v = new THREE.Vector3();

async function modello(nome){
  const {default: b64} = await import(`./modelli/${nome}.js`);
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const g = await loader.parseAsync(bin.buffer, '');
  g.scene.traverse(o => { if(o.isMesh) o.frustumCulled = false; });   // il riquadro di un modello animato costa più del disegno
  return g;
}

/* Un personaggio animato. stato(nome) sceglie l'azione, le altre sfumano via da sole. */
export class Personaggio {
  constructor(gltf, inizio = 'idle'){
    this.root = new THREE.Group(); this.corpo = gltf.scene; this.root.add(this.corpo);
    this.ossa = {}; this.corpo.traverse(o => { if(!o.isMesh && o.name) this.ossa[o.name] = o; });
    this.mixer = new THREE.AnimationMixer(this.corpo); this.azioni = {};
    for(const c of gltf.animations){ const a = this.azioni[c.name] = this.mixer.clipAction(c); a.play(); a.peso = c.name === inizio ? 1 : 0; a.setEffectiveWeight(a.peso); a.enabled = a.peso > 0; }
    this.ora = inizio; this.extra = {}; this.sguardo = 0;
  }
  // rotazione aggiunta sopra l'animazione; la posa originale viene rimessa prima del fotogramma dopo
  aggiungi(osso, asse, ang){ const o = this.ossa[osso]; (this.extra[osso] ??= o.quaternion.clone()); o.quaternion.multiply(q.setFromAxisAngle(asse, ang)); }
  // mentre un'azione sfuma nell'altra i piedi potrebbero finire sotto la strada: alza il bacino quanto basta
  poggia(){
    const b = this.ossa.hips; b.updateWorldMatrix(true, true); let giu = 0;
    for(const f of ['footL', 'footR']) for(const z of [-0.2, 0.1]) giu = Math.min(giu, this.root.worldToLocal(v.set(0, -0.105, z).applyMatrix4(this.ossa[f].matrixWorld)).y);
    if(giu < -0.005){ this.bacino = b.position.y; b.position.y -= giu; }
  }
  aggiorna(dt, nome, {tempo, passo = 1, look = 0, rapido = 14} = {}){
    for(const k in this.extra) this.ossa[k].quaternion.copy(this.extra[k]);
    this.extra = {}; if(this.bacino !== undefined){ this.ossa.hips.position.y = this.bacino; this.bacino = undefined; }
    if(nome !== this.ora){ const a = this.azioni[nome]; if(a.peso < 0.01) a.time = 0; this.ora = nome; }
    const k = Math.min(1, dt*rapido); let tot = 0;
    for(const n in this.azioni){ const a = this.azioni[n]; a.peso += ((n === nome ? 1 : 0) - a.peso)*k; if(n !== nome && a.peso < 0.01) a.peso = 0; tot += a.peso; }
    for(const n in this.azioni){ const a = this.azioni[n]; a.enabled = a.peso > 0; a.setEffectiveWeight(a.peso/tot); a.timeScale = n === 'run' ? passo : 1; }
    if(tempo !== undefined){ const a = this.azioni[nome]; a.time = Math.min(0.999, tempo)*a.getClip().duration; a.timeScale = 0; }
    this.mixer.update(dt);
    if(this.azioni[this.ora].peso/tot < 0.985) this.poggia();
    // sguardo verso la camera: gira busto, collo e testa
    this.sguardo += (look - this.sguardo)*Math.min(1, dt*10);
    if(Math.abs(this.sguardo) > 0.002){ this.aggiungi('spine', Y, this.sguardo*0.45); this.aggiungi('neck', Y, this.sguardo*0.7); this.aggiungi('head', Y, this.sguardo*0.75); }
  }
}

const pronti = {};
/* Carica i personaggi richiesti: {massi: Personaggio, …} */
export async function carica(nomi, inizi = {}){
  await Promise.all(nomi.map(async n => { pronti[n] ??= new Personaggio(await modello(n), inizi[n]); }));
  return pronti;
}
export {X as ASSE_X, Y as ASSE_Y};
