import { Engine } from './core/Engine.js';
import { InputManager } from './core/InputManager.js';
import { CameraController } from './core/CameraController.js';
import { WorldManager } from './world/WorldManager.js';
import { Player } from './entities/Player.js';
import { TrafficAI } from './entities/TrafficAI.js';
import { PoliceAI } from './entities/PoliceAI.js';
import { Vehicle } from './entities/Vehicle.js';
import { HUD } from './ui/HUD.js';
import { Minimap } from './world/Minimap.js';
import { MobileControls } from './ui/MobileControls.js';
import { PhoneUI } from './ui/PhoneUI.js';
import weaponConfig from '../data/weapons.json';

const SPAWN_POSITION = [14, 0, 270];

function boot() {
  try {
    const engine = new Engine(document.querySelector('#scene'));
    engine.setQuality('medium');
    const input = new InputManager(engine.renderer.domElement);
    const world = new WorldManager(engine.scene); world.build();
    const player = new Player(engine.scene, SPAWN_POSITION, {
      skin: 'skinLight', hair: 'hairBrown', shirt: 'shirt', pants: 'pantsNavy', shoe: 'shoeWhite',
      hairStyle: 'short', hawaiian: true
    });
    player.model.rotation.y = Math.PI;
    const vehicle = new Vehicle(engine.scene, [18, 0, 270]); world.obstacles.push(vehicle.collider);
    const camera = new CameraController(engine.camera, input); camera.follow(player.model);
    const police = new PoliceAI(engine.scene, amount => player.damage(amount));
    const population = new TrafficAI(engine.scene);
    const hud = new HUD(); const minimap = new Minimap(document.querySelector('#minimap'), world.cityPlan);
    const controls = new MobileControls();
    let playing = false, paused = true, fireCooldown = 0, reloadTimer = 0, ammo = weaponConfig.pistol.magazine;
    let toastTimer = 0, mapTimer = 0, elapsed = 0, fps = 0, district = 'OCEAN DRIVE';
    const mission = { active: false, distance: 0, progress: 0 };
    ['first', 'route', 'police'].forEach(id => {
      try { if (localStorage.getItem(`viceCityAchievement-${id}`)) document.querySelector(`#achievement-${id}`).textContent = '✓'; } catch {}
    });
    function unlockAchievement(id) {
      try { localStorage.setItem(`viceCityAchievement-${id}`, 'yes'); } catch {}
      const badge = document.querySelector(`#achievement-${id}`); if (badge) badge.textContent = '✓';
    }
    let lastPosition = player.position.clone();
    const startScreen = document.querySelector('#start-screen');
    const pauseScreen = document.querySelector('#pause-screen');
    const helpScreen = document.querySelector('#help-screen');
    const wastedScreen = document.querySelector('#wasted-screen');
    const phone = new PhoneUI({
      start: startGame, help: () => helpScreen.classList.add('open'),
      closeHelp: () => helpScreen.classList.remove('open'), mainMenu: returnToMenu,
      startMission, weather: index => engine.setWeather(index),
      heal: () => {
        if (player.money < 250) return toast('НЕДОСТАТОЧНО ДЕНЕГ');
        player.money -= 250; player.health = Math.min(100, player.health + 60); toast('ЗДОРОВЬЕ ВОССТАНОВЛЕНО');
      },
      clearWanted: () => { police.clear(); toast('РОЗЫСК СНЯТ · ТЫ СВОБОДЕН'); },
      pause: () => { paused = true; pauseScreen.classList.add('open'); },
      resume: () => { paused = false; pauseScreen.classList.remove('open'); },
      closePause: () => pauseScreen.classList.remove('open'), restart: reset,
      respawn: () => { wastedScreen.classList.remove('open'); reset(); },
      quality: level => engine.setQuality(level),
      exit: () => {
        if (history.length > 1) history.back();
        else toast('СЕССИЯ СОХРАНЕНА · МОЖНО ЗАКРЫТЬ ВКЛАДКУ');
      }
    });
    const menuQuality = document.querySelector('#menu-quality');
    menuQuality.addEventListener('change', event => {
      engine.setQuality(event.target.value);
      document.querySelector('#quality').value = event.target.value;
    });
    document.querySelector('#quality').addEventListener('change', event => { menuQuality.value = event.target.value; });
    function toast(message) {
      const box = document.querySelector('#toast'); box.textContent = message; box.classList.add('show');
      clearTimeout(toastTimer); toastTimer = setTimeout(() => box.classList.remove('show'), 2200);
    }
    function startGame() {
      unlockAchievement('first'); playing = true; paused = false; startScreen.classList.add('hidden');
      controls.start(); camera.follow(player.model);
      toast('ЛЕВЫЙ СТИК — ДВИЖЕНИЕ · СВАЙП ПО ЭКРАНУ — ОБЗОР');
    }
    function returnToMenu() {
      phone.close(); pauseScreen.classList.remove('open'); helpScreen.classList.remove('open');
      vehicle.reset(player, world.obstacles); player.respawn(SPAWN_POSITION);
      document.querySelector('#game').classList.remove('driving');
      controls.stop(); startScreen.classList.remove('hidden'); playing = false; paused = true;
    }
    function startMission() {
      mission.active = true; mission.distance = 0; mission.progress = 0;
      document.querySelector('#mission-title').textContent = 'Маршрут у моря';
      document.querySelector('#mission-copy').textContent = 'Пройди 500 метров и посмотри, что найдёшь.';
      document.querySelector('#mission-status').textContent = 'ЗАДАНИЕ · ПРОЙДЕНО 0 / 500 М';
      toast('ЗАДАНИЕ НАЧАТО · 500 МЕТРОВ ДО ФИНИША');
    }
    function reset() {
      vehicle.reset(player, world.obstacles); document.querySelector('#game').classList.remove('driving');
      document.querySelector('#vehicle-action-label').textContent = 'АВТО';
      camera.follow(player.model); player.respawn(SPAWN_POSITION); police.clear(); mission.active = false;
      mission.distance = 0; mission.progress = 0; lastPosition.copy(player.position);
      ammo = weaponConfig.pistol.magazine; reloadTimer = 0;
      paused = false; playing = true; pauseScreen.classList.remove('open'); wastedScreen.classList.remove('open');
      controls.start();
      document.querySelector('#mission-title').textContent = 'Город ждёт';
      document.querySelector('#mission-copy').textContent = 'Прогуляйся, поговори с жителями и исследуй побережье.';
      document.querySelector('#mission-status').textContent = 'ЗАДАНИЕ · ПРОГУЛКА У МОРЯ'; toast('СНОВА В ГОРОДЕ · УДАЧИ!');
    }
    function interact() {
      const game = document.querySelector('#game');
      const actionLabel = document.querySelector('#vehicle-action-label');
      if (vehicle.occupied) {
        vehicle.exit(player, world.obstacles); game.classList.remove('driving');
        actionLabel.textContent = 'АВТО'; camera.follow(player.model); toast('ТЫ ВЫШЕЛ ИЗ МАШИНЫ'); return;
      }
      if (vehicle.near(player.position)) {
        vehicle.enter(player, world.obstacles); game.classList.add('driving');
        actionLabel.textContent = 'ВЫЙТИ'; camera.follow(vehicle.mesh, true); toast('ЗА РУЛЁМ · СТИК — ПОВОРОТ И ГАЗ'); return;
      }
      const person = population.nearest(player.position, 4);
      if (person) return toast(`${person.name.toUpperCase()}: «ХОРОШЕГО ДНЯ!»`);
      toast('ПОДОЙДИ К МАШИНЕ ИЛИ ЖИТЕЛЮ, ЧТОБЫ ВЗАИМОДЕЙСТВОВАТЬ');
    }
    function fire() {
      if (fireCooldown > 0 || reloadTimer > 0) return;
      if (!ammo) { reloadTimer = 1.1; return toast('ПЕРЕЗАРЯДКА · ПОДОЖДИ СЕКУНДУ'); }
      fireCooldown = weaponConfig.pistol.fireRate; ammo--;
      const direction = camera.aimDirection();
      const hit = population.shoot(camera.position, direction, weaponConfig.pistol.damage) ||
        police.shoot(camera.position, direction, weaponConfig.pistol.damage);
      police.raise(1); unlockAchievement('police'); toast(hit ? 'ЦЕЛЬ ПОРАЖЕНА · РОЗЫСК ПОВЫШЕН' : 'ВЫСТРЕЛ · РОЗЫСК ПОВЫШЕН');
      if (!ammo) reloadTimer = 1.1;
    }
    function handleActions() {
      if (input.takeAction('phone')) phone.toggle();
      if (input.takeAction('pause')) { paused = !paused; pauseScreen.classList.toggle('open', paused); phone.close(); }
      if (input.takeAction('interact')) interact();
      if (input.isAction('fire')) fire();
    }
    function frame() {
      const dt = engine.delta(); elapsed += dt; fireCooldown = Math.max(0, fireCooldown - dt);
      if (reloadTimer > 0 && (reloadTimer -= dt) <= 0) { ammo = weaponConfig.pistol.magazine; toast('ПЕРЕЗАРЯДКА ЗАВЕРШЕНА'); }
      if (playing && !paused && player.alive) {
        handleActions();
        if (vehicle.occupied) {
          vehicle.update(dt, input.axis(), world.obstacles);
          player.position.copy(vehicle.mesh.position); player.model.position.copy(player.position);
        } else player.update(dt, input.axis(), camera.movementYaw(), input, world.obstacles);
        population.update(dt, player, world.obstacles); police.update(dt, player, world.obstacles);
        updateMission(); district = getDistrict(player.position); world.update(player.position);
      }
      if (!paused || !playing) camera.update(dt);
      if (!player.alive && playing) { paused = true; wastedScreen.classList.add('open'); }
      fps = engine.updateFps(dt);
      if (playing) {
        hud.update(player, police, mission, district, fps, ammo);
        document.querySelector('#speed-value').textContent = vehicle.occupied ? vehicle.speedKmh() : '0';
        mapTimer += dt;
        if (mapTimer > 0.16) { minimap.draw(player, police, population); mapTimer = 0; }
        document.querySelector('#clock').textContent = `${String(9 + Math.floor(elapsed / 60) % 12).padStart(2, '0')}:${String(Math.floor(elapsed) % 60).padStart(2, '0')} · ЛЕТО`;
      }
      engine.render(); requestAnimationFrame(frame);
    }
    function updateMission() {
      const moved = player.position.distanceTo(lastPosition); lastPosition.copy(player.position);
      if (!mission.active) return;
      mission.distance += moved;
      mission.progress = Math.min(100, mission.distance / 500 * 100);
      document.querySelector('#mission-status').textContent = `ЗАДАНИЕ · ПРОЙДЕНО ${Math.floor(mission.distance)} / 500 М`;
      if (mission.progress >= 100) {
        unlockAchievement('route'); mission.active = false; player.money += 500;
        document.querySelector('#mission-title').textContent = 'Молодец!';
        document.querySelector('#mission-copy').textContent = 'Прогулка завершена. Награда уже у тебя.';
        document.querySelector('#mission-status').textContent = 'ЗАДАНИЕ ВЫПОЛНЕНО · +$500'; toast('ЗАДАНИЕ ВЫПОЛНЕНО · +$500');
      }
    }
    function getDistrict(position) {
      if (position.z > 155) return 'VICE BEACH';
      if (position.z < -145) return 'DOWNTOWN';
      if (position.x > 110) return 'PALM GROVE';
      return 'OCEAN DRIVE';
    }
    startScreen.querySelector('#loading')?.classList.add('done');
    requestAnimationFrame(frame);
    console.info('[Main] Mobile free-roam scene ready');
  } catch (error) {
    console.error('[Main] Startup failed', error);
    const loading = document.querySelector('#loading');
    if (loading) loading.innerHTML = '<span>ОШИБКА ЗАПУСКА · ОТКРОЙТЕ КОНСОЛЬ</span>';
  }
}

boot();
