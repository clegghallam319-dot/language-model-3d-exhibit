// Offline teaching branches. Each row lists three possible next pieces and illustrative percentages.
// Classify the completed dish, including the paths with a trailing invitation to eat.
export function mealFor(text) {
  if (text.includes('面') || !text) return 'noodles'
  if (text.includes('羹')) return 'custard'
  if (text.includes('汤')) return 'soup'
  return 'plate'
}

function row(a, b, c, first, second) {
  const weights = [first, second, 100 - first - second]
  return { selected: a, candidates: [a, b, c].map((text, i) => ({ text, weight: weights[i] })) }
}

export function continuation(frames, words) {
  const text = words.join('')
  const last = words.at(-1)
  if (!last) return frames[0]
  if (['。', '！', '……'].includes(last)) return null
  const boiling = text.includes('煮')
  const dish = text.includes('一道')
  switch (last) {
    case '可以':
      return frames[1]
    case '建议':
      return row('试试', '做', '煮', 48, 32)
    case '不妨':
      return row('煮', '试试', '做', 42, 34)
    case '做':
      return frames[2]
    case '煮':
      return row('一', '番茄', '鸡蛋', 62, 23)
    case '试试':
      return row('番茄', '一', '鸡蛋', 56, 31)
    case '一':
      return boiling ? row('碗', '锅', '份', 65, 23) : frames[3]
    case '碗':
      return frames[4]
    case '份':
      return row('鸡蛋', '番茄', '热', 49, 36)
    case '锅':
      return row('热', '番茄', '鸡蛋', 47, 32)
    case '道':
      return row('番茄', '鸡蛋', '家常', 53, 32)
    case '家常':
      return row('番茄炒蛋', '鸡蛋羹', '炒面', 54, 29)
    case '热':
      return row('汤面', '面', '汤', 52, 34)
    case '番茄':
      return boiling
        ? row('鸡蛋', '汤', '面', 67, 23)
        : dish
          ? row('炒蛋', '炒鸡蛋', '鸡蛋汤', 63, 23)
          : frames[5]
    case '鸡蛋':
      if (dish) return row('炒番茄', '羹', '炒面', 51, 31)
      if (boiling) return row('面', '汤', '汤面', 65, 26)
      return frames[6]
    case '拌':
      return row('面', '面条', '细面', 68, 23)
    case '，':
      return row('趁热吃', '一起吃', '开饭啦', 57, 26)
    case '趁热吃':
    case '一起吃':
    case '开饭啦':
      return row('！', '。', '……', 55, 40)
    default:
      return frames[7]
  }
}
