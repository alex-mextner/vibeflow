/**
 * ConnectionLine Component
 *
 * Рисует соединительную линию между двумя узлами на canvas с плавными скруглениями.
 * Линия всегда выходит справа от источника (A) и входит слева в целевой узел (B).
 *
 * ========================================
 * АЛГОРИТМ ОТРИСОВКИ
 * ========================================
 *
 * Компонент выбирает один из трех режимов в зависимости от взаимного расположения узлов:
 *
 * ----------------------------------------
 * РЕЖИМ 1: ПРЯМАЯ ЛИНИЯ
 * ----------------------------------------
 * Условие: A левее B (x1 < x2) И разница высот < 8px
 *
 *   [A]───────────────────────────>[B]
 *
 * Простая прямая линия из точки A в точку B без изгибов.
 * Используется когда узлы выровнены горизонтально.
 *
 * ----------------------------------------
 * РЕЖИМ 2: ОБХОД ЧЕРЕЗ НИЗ
 * ----------------------------------------
 * Условие: B левее A (x2 < x1) ИЛИ узлы слишком близко (exitX >= entryX)
 *
 * Пример 1: B левее A (линия выходит справа от A, огибает снизу, входит слева в B)
 *
 *        ┌─[B]
 *        └──────┐
 *           [A]─┘
 *
 * Пример 2: Узлы перекрываются вертикально (линия идёт ниже обоих)
 *
 *        ┌─[B]
 *        │  [A]─┐
 *        └──────┘
 *
 * Алгоритм:
 * 1. Определяем нижнюю точку обхода (lowerY):
 *    - Если узлы перекрываются по Y → идём ниже обоих
 *    - Иначе → идём ниже только источника (A)
 *
 * 2. Путь с 4 скругленными углами:
 *    Start → Exit вправо → Спуск вниз → Горизонталь влево → Подъём → Вход в цель
 *
 *    Координаты:
 *    (x1,y1) → (x2,y1) → (x2,y2) → (x3,y2) → (x3,y3) → (x4,y3)
 *
 *    где:
 *    x1,y1 - начало (источник A)
 *    x2 = exitX - точка выхода вправо
 *    y2 = lowerY - нижняя точка обхода
 *    x3 = entryX - точка входа слева
 *    y3 = validY2 - высота цели
 *    x4 = validX2 - конец (цель B)
 *
 * 3. Скругления применяются на всех 4 углах:
 *    Угол 1: горизонталь → вниз
 *    Угол 2: вниз → горизонталь влево
 *    Угол 3: горизонталь → вверх/вниз (к цели)
 *    Угол 4: вверх/вниз → горизонталь вправо
 *
 * ----------------------------------------
 * РЕЖИМ 3: СТАНДАРТНЫЙ Z-ИЗГИБ
 * ----------------------------------------
 * Условие: A левее B И есть достаточно места для поворота
 *
 * Пример: Цель выше источника
 *           ┌──────>[B]
 *           │
 *   [A]─────┘
 *
 * Пример: Цель ниже источника
 *   [A]─────┐
 *           │
 *           └──────>[B]
 *
 * Алгоритм:
 * 1. Путь с 2 скругленными углами:
 *    Start → Exit вправо → Поворот → Вертикаль → Поворот → Вход в цель
 *
 *    Координаты:
 *    (x1,y1) → (x2,y1) → (x2,y2) → (x3,y2)
 *
 *    где:
 *    x1,y1 - начало (источник A)
 *    x2 = exitX - точка поворота
 *    y2 = validY2 - высота цели
 *    x3 = validX2 - конец (цель B)
 *
 * 2. Скругления:
 *    Угол 1: горизонталь → вертикаль (вверх или вниз)
 *    Угол 2: вертикаль → горизонталь (к цели)
 *
 * ----------------------------------------
 * РАСЧЕТ РАДИУСА СКРУГЛЕНИЯ
 * ----------------------------------------
 * Радиус ограничен самым узким местом пути, чтобы скругления не налезали друг на друга:
 *
 * r = Math.min(
 *   cornerRadius,           // Желаемый радиус (8px)
 *   verticalDist / 2,       // Половина вертикального отрезка
 *   horizontalDist / 2      // Половина горизонтального отрезка
 * )
 *
 * Пример проблемы без ограничения:
 *
 *   Слишком большой радиус:        Правильный радиус:
 *   [A]─╮                          [A]─┐
 *       ╰─>[B]  ✗ ПЛОХО                └─>[B]  ✓ ХОРОШО
 *   (скругление больше               (скругление подстроено
 *    чем расстояние)                  под доступное место)
 *
 * ----------------------------------------
 * SVG PATH КОМАНДЫ
 * ----------------------------------------
 * M x y        - Move: переместить курсор в точку (x,y)
 * L x y        - Line: прямая линия до точки (x,y)
 * Q cx cy x y  - Quadratic Bezier: квадратичная кривая Безье
 *                cx,cy - контрольная точка (угол)
 *                x,y - конечная точка
 *
 * Пример скругления:
 *   L 90 10 Q 100 10 100 18
 *
 *   Означает:
 *   1. Прямая до точки (90, 10)
 *   2. Скругление через контрольную точку (100, 10) - угол
 *   3. Конец кривой в точке (100, 18)
 *
 *   10 ────────╮ (контрольная точка 100,10)
 *              │
 *   18         • (конец 100,18)
 *            100
 *
 * ----------------------------------------
 * КООРДИНАТНЫЕ СИСТЕМЫ
 * ----------------------------------------
 * Компонент работает с двумя координатными системами:
 *
 * 1. Глобальные координаты (x1, y1, x2, y2):
 *    - Координаты узлов относительно всего canvas
 *    - Используются для расчета bounding box
 *
 * 2. Локальные координаты SVG:
 *    - SVG размещается абсолютно по bounding box
 *    - Внутри SVG координаты пересчитываются: localX = globalX - left
 *    - Это позволяет SVG быть минимального размера (экономия памяти)
 *
 * Пример:
 *   Глобальные: A(100, 200) → B(500, 300)
 *   Bounding box: left=90, top=190 (с padding=10)
 *   Локальные в SVG: A(10, 10) → B(410, 110)
 */
/** biome-ignore-all lint/a11y/noStaticElementInteractions: SVG with interaction */
import { memo } from "react";

interface ConnectionLineProps {
  x1: number; // Координата X начальной точки (источник)
  y1: number; // Координата Y начальной точки
  x2: number; // Координата X конечной точки (цель)
  y2: number; // Координата Y конечной точки
  stroke?: string; // Цвет линии
  strokeWidth?: number; // Толщина линии
  dashed?: boolean; // Пунктирная линия
  isSelected?: boolean; // Выделена ли связь
  isHovered?: boolean; // Наведён ли курсор
  connectionId?: string; // ID связи для выделения
  zIndex?: number; // z-index для временных линий
  disablePointerEvents?: boolean; // Полностью отключить pointer events (для временных линий)
  readonly?: boolean; // Readonly mode - disable all interactions
  entryTop?: boolean; // Вход в целевую ноду сверху (вместо слева)
}

const ConnectionLineComponent: React.FC<ConnectionLineProps> = ({
  x1,
  y1,
  x2,
  y2,
  stroke = "#828282",
  strokeWidth = 2,
  dashed = false,
  isSelected = false,
  isHovered = false,
  connectionId,
  zIndex = 1,
  readonly = false,
  entryTop = false,
}) => {
  // Защита от NaN и Infinity - если координаты невалидные, ставим 0
  const validX1 = Number.isFinite(x1) ? x1 : 0;
  const validY1 = Number.isFinite(y1) ? y1 : 0;
  const validX2 = Number.isFinite(x2) ? x2 : 0;
  const validY2 = Number.isFinite(y2) ? y2 : 0;

  // Если точки слишком близко (< 10px общее расстояние) - не рисуем линию
  const distanceX = Math.abs(validX2 - validX1);
  const distanceY = Math.abs(validY2 - validY1);
  const totalDistance = Math.sqrt(distanceX * distanceX + distanceY * distanceY);
  if (totalDistance < 10) {
    return null;
  }

  // Константы для расчета пути
  const minSegmentLength = 40; // Минимальная длина горизонтального сегмента при выходе/входе
  const nodeHeight = 100; // Примерная высота узла (для определения перекрытий)
  const verticalOffset = 50; // Отступ вниз при обходе узлов

  // Точки выхода и входа: всегда выходим вправо от источника, входим слева в цель
  const exitX = validX1 + minSegmentLength; // Точка где линия начинает поворачивать
  const entryX = validX2 - minSegmentLength; // Точка где линия заканчивает поворот перед целью

  // Массивы всех X и Y координат для расчета bounding box
  let allX: number[];
  let allY: number[];

  // === РЕЖИМ 1: Прямая линия ===
  // Если источник левее цели И их высоты почти совпадают - рисуем прямую
  const heightDiff = Math.abs(validY2 - validY1);
  const isHorizontalAlignment = validX1 < validX2 && heightDiff < 8;

  if (isHorizontalAlignment) {
    // Просто прямая из A в B, без изгибов
    allX = [validX1, validX2];
    allY = [validY1, validY2];
  }
  // === РЕЖИМ 2: Обход через низ ===
  // Если цель левее источника ИЛИ узлы слишком близко друг к другу
  else if (validX2 < validX1 || exitX >= entryX) {
    // Проверяем, перекрываются ли узлы по вертикали
    const node1Top = validY1 - nodeHeight / 2;
    const node1Bottom = validY1 + nodeHeight / 2;
    const node2Top = validY2 - nodeHeight / 2;
    const node2Bottom = validY2 + nodeHeight / 2;
    const nodesOverlap = !(node1Bottom < node2Top || node2Bottom < node1Top);

    // Если перекрываются - идём ниже обоих узлов, иначе только ниже источника
    const lowerY = nodesOverlap
      ? Math.max(validY1, validY2) + nodeHeight / 2 + verticalOffset
      : validY1 + nodeHeight / 2 + verticalOffset;

    // Путь: start -> выход вправо -> спуск вниз -> горизонталь влево -> подъём -> вход в цель
    allX = [validX1, exitX, entryX, validX2];
    allY = [validY1, lowerY, validY2];
  }
  // === РЕЖИМ 3: Стандартный Z-изгиб ===
  else {
    // Простой путь: выход вправо -> поворот к цели по Y -> вход слева
    allX = [validX1, exitX, validX2];
    allY = [validY1, validY2];
  }

  // === Расчет Bounding Box ===
  // SVG размещается абсолютно, нужно знать его размеры и позицию
  const padding = 10; // Отступ чтобы линия не обрезалась по краям
  const left = Math.min(...allX) - padding;
  const right = Math.max(...allX) + padding;
  const top = Math.min(...allY) - padding;
  const bottom = Math.max(...allY) + padding;

  const width = right - left;
  const height = bottom - top;

  // === Построение SVG Path ===
  const cornerRadius = 8; // Желаемый радиус скругления углов
  let localPath: string;

  if (isHorizontalAlignment) {
    // РЕЖИМ 1: Прямая линия - просто M (move) и L (line)
    const x1 = validX1 - left; // Переводим в локальные координаты SVG
    const y1 = validY1 - top;
    const x2 = validX2 - left;
    const y2 = validY2 - top;
    localPath = `M${x1} ${y1}L${x2} ${y2}`;
  } else if (validX2 < validX1 || exitX >= entryX) {
    // РЕЖИМ 2: Обход через низ с 4 скругленными углами

    // Пересчитываем перекрытие и нижнюю точку (дублируем логику выше)
    const node1Top = validY1 - nodeHeight / 2;
    const node1Bottom = validY1 + nodeHeight / 2;
    const node2Top = validY2 - nodeHeight / 2;
    const node2Bottom = validY2 + nodeHeight / 2;
    const nodesOverlap = !(node1Bottom < node2Top || node2Bottom < node1Top);

    const lowerY = nodesOverlap
      ? Math.max(validY1, validY2) + nodeHeight / 2 + verticalOffset
      : validY1 + nodeHeight / 2 + verticalOffset;

    // Переводим координаты в локальную систему SVG
    const x1 = validX1 - left; // Начало (источник)
    const y1 = validY1 - top;
    const x2 = exitX - left; // Точка выхода вправо
    const y2 = lowerY - top; // Нижняя точка (спуск)
    const x3 = entryX - left; // Точка входа слева
    const y3 = validY2 - top; // Конечная высота
    const x4 = validX2 - left; // Конец (цель)

    // Расстояния между точками для расчета радиуса
    const horizontalDist = Math.abs(x2 - x3); // Горизонталь внизу
    const verticalDistFirst = Math.abs(y2 - y1); // Спуск вниз
    const verticalDistSecond = Math.abs(y3 - y2); // Подъем вверх

    // Радиус ограничен самым узким местом, чтобы углы не налезали друг на друга
    const r = Math.min(
      cornerRadius, // Желаемый радиус
      verticalDistFirst / 2, // Половина вертикального спуска
      verticalDistSecond / 2, // Половина вертикального подъема
      horizontalDist / 2, // Половина горизонтали
      (x2 - x1) / 2, // Половина начального горизонтального сегмента
      (x4 - x3) / 2, // Половина конечного горизонтального сегмента
    );

    // Определяем направление движения по вертикали (вниз или вверх от нижней точки)
    const verticalSegmentGoingDown = y3 > y2;

    // Строим путь с 4 скругленными углами:
    // SVG Path команды:
    // M x y - переместить курсор
    // L x y - прямая линия
    // Q cx cy x y - квадратичная кривая Безье (cx,cy - контрольная точка, x,y - конец)

    localPath = `M${x1} ${y1}`; // Начало

    // Угол 1: горизонталь -> вниз
    localPath += `L${x2 - r} ${y1}Q${x2} ${y1} ${x2} ${y1 + r}`;

    // Угол 2: вниз -> горизонталь влево
    localPath += `L${x2} ${y2 - r}Q${x2} ${y2} ${x2 - r} ${y2}`;

    if (verticalSegmentGoingDown) {
      // Идём вниз к цели
      // Угол 3: горизонталь -> вниз
      localPath += `L${x3 + r} ${y2}Q${x3} ${y2} ${x3} ${y2 + r}`;
      // Угол 4: вниз -> горизонталь вправо
      localPath += `L${x3} ${y3 - r}Q${x3} ${y3} ${x3 + r} ${y3}`;
    } else {
      // Идём вверх к цели
      // Угол 3: горизонталь -> вверх
      localPath += `L${x3 + r} ${y2}Q${x3} ${y2} ${x3} ${y2 - r}`;
      // Угол 4: вверх -> горизонталь вправо
      localPath += `L${x3} ${y3 + r}Q${x3} ${y3} ${x3 + r} ${y3}`;
    }

    localPath += `L${x4} ${y3}`; // Финальная горизонталь до цели
  } else {
    // РЕЖИМ 3: Стандартный Z-изгиб с 2-3 скругленными углами

    const x1 = validX1 - left; // Начало
    const y1 = validY1 - top;
    const x2 = exitX - left; // Точка поворота
    const y2 = validY2 - top; // Высота цели
    const x3 = validX2 - left; // Конец

    const goingDown = y2 > y1; // Определяем направление (вниз или вверх)
    const r = cornerRadius;

    if (entryTop) {
      // Вход сверху в целевую ноду: простая линия - горизонталь вправо -> вертикаль вниз к цели
      // Путь: начало -> горизонталь вправо до позиции над целью -> поворот -> вертикаль вниз к цели
      localPath =
        `M${x1} ${y1}` + // Начало
        `L${x3 - r} ${y1}` + // Горизонталь до позиции над целью
        `Q${x3} ${y1} ${x3} ${y1 + r}` + // Поворот вниз
        `L${x3} ${y2}`; // Вертикаль вниз к цели
    } else {
      // Стандартный вход слева: горизонталь -> вертикаль -> горизонталь к цели
      localPath =
        `M${x1} ${y1}` + // Начало
        `L${x2 - r} ${y1}` + // Горизонталь до угла
        `Q${x2} ${y1} ${x2} ${y1 + (goingDown ? r : -r)}` + // Угол 1: поворот вниз/вверх
        `L${x2} ${y2 - (goingDown ? r : -r)}` + // Вертикаль
        `Q${x2} ${y2} ${x2 + r} ${y2}` + // Угол 2: поворот к цели
        `L${x3} ${y2}`; // Горизонталь до конца
    }
  }

  // Применяем толщину и цвет при выделении или ховере
  const actualStrokeWidth = isSelected ? 5 : isHovered ? strokeWidth + 2 : strokeWidth;
  const selectionColor = getComputedStyle(document.documentElement).getPropertyValue('--selection-color').trim() || 'rgba(96, 165, 250, 0.5)';
  const actualStroke = isSelected ? selectionColor : isHovered ? selectionColor : stroke;

  // === Рендер ===
  // Абсолютное позиционирование SVG по рассчитанному bounding box
  return (
    <div
      style={{
        position: "absolute",
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
        pointerEvents: "none",
        zIndex,
      }}
      data-connection-container="true"
      data-connection-id={connectionId}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Connection line"
        data-connection-line="true"
      >
        {/* Невидимая толстая линия для определения попадания курсора */}
        <path
          d={localPath}
          stroke="transparent"
          strokeWidth={Math.max(actualStrokeWidth + 10, 15)}
          fill="none"
          data-hit-area="true"
          style={{ pointerEvents: readonly ? "none" : "stroke", cursor: readonly ? "default" : "pointer" }}
        />
        {/* Видимая линия */}
        <path
          d={localPath}
          stroke={actualStroke}
          strokeWidth={actualStrokeWidth}
          strokeDasharray={dashed ? "4 4" : undefined}
          fill="none"
          data-visible-line="true"
          data-default-stroke={stroke}
          data-default-width={strokeWidth}
          style={{
            transition: "stroke 0.08s ease-out, stroke-width 0.08s ease-out",
            pointerEvents: "none",
          }}
        />
      </svg>
    </div>
  );
};

// Memoize to prevent recalculation when coordinates don't change
export const ConnectionLine = memo(ConnectionLineComponent, (prevProps, nextProps) => {
  // Only re-render if coordinates, selection, or style props change
  return (
    prevProps.x1 === nextProps.x1 &&
    prevProps.y1 === nextProps.y1 &&
    prevProps.x2 === nextProps.x2 &&
    prevProps.y2 === nextProps.y2 &&
    prevProps.isSelected === nextProps.isSelected &&
    prevProps.isHovered === nextProps.isHovered &&
    prevProps.stroke === nextProps.stroke &&
    prevProps.strokeWidth === nextProps.strokeWidth &&
    prevProps.dashed === nextProps.dashed &&
    prevProps.zIndex === nextProps.zIndex &&
    prevProps.readonly === nextProps.readonly
  );
});
