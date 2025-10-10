/**
 * AIConnectionLine Component
 *
 * Рисует плавную S-образную кривую между саб-нодой и AI Agent нодой.
 * Линия всегда выходит сверху или снизу от источника и входит сверху или снизу в цель.
 * Используется кубическая кривая Безье (C) для плавных переходов.
 */

interface AIConnectionLineProps {
  x1: number; // X начальной точки
  y1: number; // Y начальной точки
  x2: number; // X конечной точки
  y2: number; // Y конечной точки
  exitTop?: boolean; // Выход сверху (иначе снизу)
  entryTop?: boolean; // Вход сверху (иначе снизу)
  stroke?: string; // Цвет линии
  strokeWidth?: number; // Толщина линии
  isSelected?: boolean; // Выделена ли связь
  isHovered?: boolean; // Наведён ли курсор
  connectionId?: string; // ID связи для выделения
  zIndex?: number; // z-index для контроля наложения
  onClick?: (connectionId: string, event: React.MouseEvent) => void; // Клик по связи
  onMouseEnter?: (connectionId: string) => void; // Наведение на связь
  onMouseLeave?: () => void; // Уход с связи
  readonly?: boolean; // Readonly mode - disable all interactions
}

export const SubConnectionLine: React.FC<AIConnectionLineProps> = ({
  x1,
  y1,
  x2,
  y2,
  exitTop = false,
  entryTop = true,
  stroke = "#999",
  strokeWidth = 1.5,
  isSelected = false,
  isHovered = false,
  connectionId,
  zIndex = 1,
  onClick,
  onMouseEnter,
  onMouseLeave,
  readonly = false,
}) => {
  const handleClick = (e: React.MouseEvent) => {
    if (connectionId && onClick) {
      e.stopPropagation();
      onClick(connectionId, e);
    }
  };

  const handleMouseEnter = () => {
    if (connectionId && onMouseEnter) {
      onMouseEnter(connectionId);
    }
  };

  const handleMouseLeave = () => {
    if (onMouseLeave) {
      onMouseLeave();
    }
  };
  // Защита от невалидных координат
  const validX1 = Number.isFinite(x1) ? x1 : 0;
  const validY1 = Number.isFinite(y1) ? y1 : 0;
  const validX2 = Number.isFinite(x2) ? x2 : 0;
  const validY2 = Number.isFinite(y2) ? y2 : 0;

  // Расстояние между точками по вертикали
  const verticalDist = Math.abs(validY2 - validY1);

  // Оттягиваем контрольные точки на 50% вертикального расстояния (симметрично)
  const controlOffset = Math.max(verticalDist * 0.5, 60);

  // Расчет bounding box с учетом контрольных точек
  const padding = 20; // Дополнительный отступ для пунктирной линии
  const left = Math.min(validX1, validX2) - padding;
  const right = Math.max(validX1, validX2) + padding;

  // Учитываем контрольные точки при расчете top/bottom
  const minY = Math.min(validY1, validY2);
  const maxY = Math.max(validY1, validY2);
  const top = minY - controlOffset - padding;
  const bottom = maxY + controlOffset + padding;

  const width = right - left;
  const height = bottom - top;

  // Локальные координаты в SVG
  const localX1 = validX1 - left;
  const localY1 = validY1 - top;
  const localX2 = validX2 - left;
  const localY2 = validY2 - top;

  // Контрольные точки для кубической кривой Безье
  // Первая контрольная точка создает прямой выход
  const control1X = localX1;
  const control1Y = exitTop ? localY1 - controlOffset : localY1 + controlOffset;

  // Вторая контрольная точка создает прямой вход (симметрично первой)
  const control2X = localX2;
  const control2Y = entryTop ? localY2 - controlOffset : localY2 + controlOffset;

  // Строим путь: единая кубическая кривая Безье от начала до конца
  // Контрольные точки создают прямые участки в начале и конце
  const path = `M ${localX1} ${localY1} C ${control1X} ${control1Y}, ${control2X} ${control2Y}, ${localX2} ${localY2}`;

  // Применяем толщину и цвет при выделении или ховере
  const actualStrokeWidth = isSelected ? 5 : isHovered ? strokeWidth + 2 : strokeWidth;
  const selectionColor = getComputedStyle(document.documentElement).getPropertyValue('--selection-color').trim() || 'rgba(96, 165, 250, 0.5)';
  const actualStroke = isSelected ? selectionColor : isHovered ? selectionColor : stroke;

  return (
    <div
      style={{
        position: "absolute",
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
        cursor: "pointer",
        pointerEvents: "none",
        zIndex,
      }}
      data-ai-connection="true"
      data-connection-id={connectionId}
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="AI connection line"
        data-ai-connection-line="true"
      >
        {/* Невидимая толстая линия для определения попадания курсора */}
        <path
          d={path}
          stroke="transparent"
          strokeWidth={Math.max(actualStrokeWidth + 10, 15)}
          fill="none"
          strokeLinecap="round"
          data-hit-area="true"
          style={{ pointerEvents: readonly ? "none" : "stroke", cursor: readonly ? "default" : "pointer" }}
        />
        {/* Видимая линия (пунктирная или сплошная при выделении) */}
        <path
          d={path}
          stroke={actualStroke}
          strokeWidth={actualStrokeWidth}
          strokeDasharray={isSelected ? "0" : "4 4"}
          fill="none"
          strokeLinecap="round"
          style={{
            transition: "stroke 0.08s ease-out, stroke-width 0.08s ease-out",
            pointerEvents: "none",
          }}
        />
      </svg>
    </div>
  );
};
