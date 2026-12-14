import { Engine } from './core/Engine.js';
import { InputManager } from './core/InputManager.js';
import { CameraController } from './core/CameraController.js';
import { WorldManager } from './world/WorldManager.js';
import { Player } from './entities/Player.js';
import { CarEntity } from './entities/vehicles/CarEntity.js';
import { TrafficAI } from './entities/TrafficAI.js';
import { PoliceAI } from './entities/PoliceAI.js';
import { HUD } from './ui/HUD.js';
import { Minimap } from './world/Minimap.js';
import { MobileControls } from './ui/MobileControls.js';
import { PhoneUI } from './ui/PhoneUI.js';
import weaponConfig from '../data/weapons.json';
import * as THREE from 'three';
import { resolveWorldPosition } from './core/Physics.js';

function boot() {
  try {
    const engine = new Engine(document.querySelector('#scene'));
    engine.setQuality('medium');
    const input = new InputManager(engine.renderer.domElement);
    const world = new WorldManager(engine.scene); world.build();
    const player = new Player(engine.scene, [0, 0, 10]);
    const car = new CarEntity(engine.scene, [1, 0, 18], { onCollision: () => car.damage(4) });
    const camera = new CameraController(engine.camera, input); camera.follow(player.model);
    let activeVehicle = null, police;
    police = new PoliceAI(engine.scene, amount => player.damage(amount));
    const traffic = new TrafficAI(engine.scene, amount => {
      if (activeVehicle) activeVehicle.damage(amount); else player.damage(amount);
      police.raise(1); toast('СТОЛКНОВЕНИЕ · ПОЛИЦИЯ УЖЕ В ПУТИ');
    });
    const hud = new HUD(), minimap = new Minimap(document.querySelector('#minimap'));
    const controls = new MobileControls();
    let paused = false, fireCooldown = 0, reloadTimer = 0, ammo = weaponConfig.pistol.magazine;
    let toastTimer = 0, minimapTimer = 0, fps = 0;
    let district = '', elapsed = 0, lastPosition = player.position.clone();
    const mission = { active: false, distance: 0, progress: 0 };
    const pauseScreen = document.querySelector('#pause-screen');
    const wastedScreen = document.querySelector('#wasted-screen');
    const phone = new PhoneUI({
      callCar: () => {
        if (activeVehicle) return toast('ТЫ УЖЕ ЗА РУЛЁМ');
        car.position.set(player.position.x + 3, 0, player.position.z + 2);
        resolveWorldPosition(car.position, 1.5, world.obstacles);
        car.speed = 0; car.repair(); toast('СПОРТКАР ПОДАН К БЛИЖАЙШЕЙ УЛИЦЕ');
      },
      startMission: () => startMission(), weather: index => engine.setWeather(index),
      heal: () => { if (player.money < 250) return toast('НЕДОСТАТОЧНО ДЕНЕГ'); player.money -= 250; player.health = Math.min(100, player.health + 60); toast('АПТЕЧКА · ЗДОРОВЬЕ ВОССТАНОВЛЕНО'); },
      clearWanted: () => { police.clear(); toast('РОЗЫСК СНЯТ · ТЫ СВОБОДЕН'); },
      pause: () => { paused = true; pauseScreen.classList.add('open'); },
      resume: () => { paused = false; pauseScreen.classList.remove('open'); },
      closePause: () => pauseScreen.classList.remove('open'),
      restart: () => reset(), respawn: () => { wastedScreen.classList.remove('open'); reset(); },
      quality: level => engine.setQuality(level)
    });
    function toast(message) {
      const box = document.querySelector('#toast'); box.textContent = message; box.classList.add('show');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => box.classList.remove('show'), 2300);
    }
    function startMission() {
      mission.active = true; mission.distance = 0; mission.progress = 0;
      document.querySelector('#mission-title').textContent = 'Экскурсия у моря';
      document.querySelector('#mission-copy').textContent = 'Преодолей 350 метров пешком или за рулём.';
      document.querySelector('#mission-status').textContent = 'ЗАДАНИЕ · ПРОЙДЕНО 0 / 350 М';
      toast('ЗАДАНИЕ НАЧАТО · 350 МЕТРОВ ДО ФИНИША');
    }
    function reset() {
      player.respawn([0, 0, 10]); car.position.set(1, 0, 18); car.speed = 0; car.repair();
      activeVehicle = null; controls.setDriving(false); camera.follow(player.model); police.clear();
      mission.active = false; mission.distance = 0; mission.progress = 0;
      ammo = weaponConfig.pistol.magazine; reloadTimer = 0;
      wastedScreen.classList.remove('open'); paused = false;
      document.querySelector('#mission-title').textContent = 'Город ждёт';
      document.querySelector('#mission-copy').textContent = 'Прогуляйся, найди машину или просто исследуй побережье.';
      document.querySelector('#mission-status').textContent = 'ЗАДАНИЕ · ПРОГУЛКА У МОРЯ';
      lastPosition.copy(player.position); toast('СНОВА В ГОРОДЕ · УДАЧИ!');
    }
    function interact() {
      if (activeVehicle) {
        player.model.visible = true; player.position.copy(activeVehicle.position).add(new THREE.Vector3(2.4, 0, 0));
        activeVehicle.speed *= 0.6; activeVehicle = null; controls.setDriving(false); camera.follow(player.model);
        toast('ТЫ ВЫШЕЛ ИЗ МАШИНЫ'); return;
      }
      if (player.position.distanceTo(car.position) > 7) return toast('ПОДОЙДИ БЛИЖЕ К МАШИНЕ');
      activeVehicle = car; player.model.visible = false; controls.setDriving(true); camera.follow(car.model, true);
      toast('ЗА РУЛЁМ · СТИК ДЛЯ ПОВОРОТА, КНОПКА ГАЗА ДЛЯ РАЗГОНА');
    }
    function fire() {
      if (fireCooldown > 0 || reloadTimer > 0) return;
      if (ammo <= 0) { reloadTimer = 1.1; return toast('ПЕРЕЗАРЯДКА · ПОДОЖДИ СЕКУНДУ'); }
      fireCooldown = weaponConfig.pistol.fireRate; ammo--;
      const direction = camera.aimDirection();
      const hit = traffic.shoot(camera.position, direction, weaponConfig.pistol.damage) ||
        police.shoot(camera.position, direction, weaponConfig.pistol.damage);
      police.raise(1); toast(hit ? 'ЦЕЛЬ ПОРАЖЕНА · РОЗЫСК ПОВЫШЕН' : 'ВЫСТРЕЛ · РОЗЫСК ПОВЫШЕН');
      if (ammo === 0) reloadTimer = 1.1;
    }
    function handleActions() {
      if (input.takeAction('phone')) phone.toggle();
      if (input.takeAction('pause')) { paused = !paused; pauseScreen.classList.toggle('open', paused); phone.close(); }
      if (input.takeAction('interact')) interact();
      if (!activeVehicle && input.isAction('fire')) fire();
    }
    function frame() {
      const dt = engine.delta(); elapsed += dt; fireCooldown = Math.max(0, fireCooldown - dt);
      if (reloadTimer > 0 && (reloadTimer -= dt) <= 0) { ammo = weaponConfig.pistol.magazine; toast('ПЕРЕЗАРЯДКА ЗАВЕРШЕНА'); }
      if (!paused && player.alive) {
        handleActions();
        const axis = input.axis();
        if (activeVehicle) {
          activeVehicle.update(dt, axis, world.obstacles, input.isAction('accelerate'), input.isAction('brake'));
          if (!activeVehicle.alive) { activeVehicle = null; player.model.visible = true; controls.setDriving(false); camera.follow(player.model); toast('МАШИНА СЛОМАНА'); }
        } else player.update(dt, axis, camera.movementYaw(), input, world.obstacles);
        const target = activeVehicle ?? player;
        traffic.update(dt, player, activeVehicle);
        police.update(dt, target, world.obstacles);
        camera.follow(activeVehicle?.model ?? player.model, Boolean(activeVehicle)); camera.update(dt);
        world.update(target.position);
        updateMission(target.position, dt); district = getDistrict(target.position);
      }
      if (!player.alive) { paused = true; wastedScreen.classList.add('open'); }
      fps = engine.updateFps(dt);
      hud.update(player, activeVehicle, police, mission, district || 'OCEAN DRIVE', fps, ammo);
      minimapTimer += dt;
      if (minimapTimer > 0.15) { minimap.draw(player, activeVehicle, police, traffic); minimapTimer = 0; }
      document.querySelector('#clock').textContent = `${String(9 + Math.floor(elapsed / 60) % 12).padStart(2, '0')}:${String(Math.floor(elapsed) % 60).padStart(2, '0')} · ЛЕТО`;
      engine.render(); requestAnimationFrame(frame);
    }
    function updateMission(position) {
      const distance = position.distanceTo(lastPosition); lastPosition.copy(position);
      if (!mission.active) return;
      mission.distance += distance; mission.progress = Math.min(100, mission.distance / 350 * 100);
      document.querySelector('#mission-status').textContent = `ЗАДАНИЕ · ПРОЙДЕНО ${Math.min(350, Math.floor(mission.distance))} / 350 М`;
      if (mission.progress >= 100) {
        mission.active = false; player.money += 500;
        document.querySelector('#mission-title').textContent = 'Молодец!';
        document.querySelector('#mission-copy').textContent = 'Побережье твоё. Награда за задание уже у тебя.';
        document.querySelector('#mission-status').textContent = 'ЗАДАНИЕ ВЫПОЛНЕНО · +$500'; toast('ЗАДАНИЕ ВЫПОЛНЕНО · +$500');
      }
    }
    function getDistrict(position) {
      if (position.z > 155) return 'VICE BEACH';
      if (position.z < -145) return 'DOWNTOWN';
      if (position.x > 110) return 'PALM GROVE';
      return 'OCEAN DRIVE';
    }
    requestAnimationFrame(() => document.querySelector('#loading').classList.add('done'));
    requestAnimationFrame(frame);
    console.info('[Main] Vice City is ready. Walk, drive, explore, and try the phone.');
  } catch (error) {
    console.error('[Main] Startup failed', error);
    const loading = document.querySelector('#loading');
    if (loading) loading.innerHTML = '<span>ОШИБКА ЗАПУСКА · ОТКРОЙТЕ КОНСОЛЬ</span>';
  }
}

boot();
