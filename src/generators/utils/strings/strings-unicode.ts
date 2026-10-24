import { TestSuites } from '../../../utils/configurator';
import type { TrackingValue } from '../../possible-values';
import { Series } from '../../series';

export function stringsUnicode(
  parameterName: string,
  tests: TestSuites[],
): TrackingValue<string>[] {
  if (!tests.includes(TestSuites.advanced_strings)) {
    return [];
  }
  return [
    {
      value:
        '\u0001\u0002\u0003\u0004\u0005\u0006\u0007\b\u000E\u000F\u0010\u0011\u0012\u0013\u0014\u0015\u0016\u0017\u0018\u0019\u001A\u001B\u001C\u001D\u001E\u001F',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Unicode Escapes Special Characters',
    },
    {
      value: '',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Unicode Escapes Special Characters',
    },
    {
      value: '\t\u000B\f       　',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Unicode Escapes Special Characters',
    },
    {
      value:
        '­؀؁؂؃؄؅؜۝܏᠎​‌‍‎‏‪‫‬‭‮⁠⁡⁢⁣⁤⁦⁧⁨⁩⁪⁫⁬⁭⁮⁯﻿￹￺￻𑂽𛲠𛲡𛲢𛲣𝅳𝅴𝅵𝅶𝅷𝅸𝅹𝅺󠀁󠀠󠀡󠀢󠀣󠀤󠀥󠀦󠀧󠀨󠀩󠀪󠀫󠀬󠀭󠀮󠀯󠀰󠀱󠀲󠀳󠀴󠀵󠀶󠀷󠀸󠀹󠀺󠀻󠀼󠀽󠀾󠀿󠁀󠁁󠁂󠁃󠁄󠁅󠁆󠁇󠁈󠁉󠁊󠁋󠁌󠁍󠁎󠁏󠁐󠁑󠁒󠁓󠁔󠁕󠁖󠁗󠁘󠁙󠁚󠁛󠁜󠁝󠁞󠁟󠁠󠁡󠁢󠁣󠁤󠁥󠁦󠁧󠁨󠁩󠁪󠁫󠁬󠁭󠁮󠁯󠁰󠁱󠁲󠁳󠁴󠁵󠁶󠁷󠁸󠁹󠁺󠁻󠁼󠁽󠁾󠁿',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Unicode Escapes Special Characters',
    },
    {
      value: '﻿',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Unicode Escapes Special Characters',
    },
    {
      value: '￾',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special Characters',
    },
    {
      value: 'Ω≈ç√∫˜µ≤≥÷',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value: 'åß∂ƒ©˙∆˚¬…æ',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value: 'œ∑´®†¥¨ˆøπ“‘',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value: '¡™£¢∞§¶•ªº–≠',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value: '¸˛Ç◊ı˜Â¯˘¿',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value: 'ÅÍÎÏ˝ÓÔÒÚÆ☃',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value: 'Œ„´‰ˇÁ¨ˆØ∏”’',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value: '`⁄€‹›ﬁﬂ‡°·‚—±',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value: '⅛⅜⅝⅞',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Symbols',
    },
    {
      value:
        'ЁЂЃЄЅІЇЈЉЊЋЌЍЎЏАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Cyrillic',
    },
    {
      value: '٠١٢٣٤٥٦٧٨٩',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Hebrew',
    },
    { value: '⁰⁴⁵', pathOfInterest: parameterName, reasonOfInterest: 'Exp' },
    { value: '₀₁₂', pathOfInterest: parameterName, reasonOfInterest: 'Sub' },
    {
      value: '⁰⁴⁵₀₁₂',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Exp+Sub',
    },
    {
      value:
        'ด้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็ ด้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็ ด้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็็้้้้้้้้็็็็็้้้้้็็็็',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Vertical Unicode Injection',
    },
    { value: "'", pathOfInterest: parameterName, reasonOfInterest: 'Quotes' },
    { value: '"', pathOfInterest: parameterName, reasonOfInterest: 'Quotes' },
    { value: "''", pathOfInterest: parameterName, reasonOfInterest: 'Quotes' },
    { value: '""', pathOfInterest: parameterName, reasonOfInterest: 'Quotes' },
    {
      value: "'\"'",
      pathOfInterest: parameterName,
      reasonOfInterest: 'Quotes',
    },
    {
      value: "\"''''\"'\"",
      pathOfInterest: parameterName,
      reasonOfInterest: 'Quotes',
    },
    {
      value: "\"'\"'\"''''\"",
      pathOfInterest: parameterName,
      reasonOfInterest: 'Quotes',
    },
    {
      value: '田中さんにあげて下さい',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Japanese',
    },
    {
      value: 'パーティーへ行かないか',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Japanese',
    },
    {
      value: '和製漢語',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Chinese',
    },
    {
      value: '部落格',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Chinese',
    },
    {
      value: '사회과학원 어학연구소',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Korean',
    },
    {
      value: '찦차를 타고 온 펲시맨과 쑛다리 똠방각하',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Korean',
    },
    {
      value: '社會科學院語學研究所',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Chinese',
    },
    {
      value: '울란바토르',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Korean',
    },
    {
      value: '𠜎𠜱𠝹𠱓𠱸𠲖𠳏',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Chinese',
    },
    {
      value:
        '𐐜 𐐔𐐇𐐝𐐀𐐡𐐇𐐓 𐐙𐐊𐐡𐐝𐐓/𐐝𐐇𐐗𐐊𐐤𐐔 𐐒𐐋𐐗 𐐒𐐌 𐐜 𐐡𐐀𐐖𐐇𐐤𐐓𐐝 𐐱𐑂 𐑄 𐐔𐐇𐐝𐐀𐐡𐐇𐐓 𐐏𐐆𐐅𐐤𐐆𐐚𐐊𐐡𐐝𐐆𐐓𐐆',
      pathOfInterest: parameterName,
      reasonOfInterest: '',
    },
    {
      value: '表ポあA鷗ŒéＢ逍Üßªąñ丂㐀𠀀',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Mixed',
    },
    { value: 'Ⱥ', pathOfInterest: parameterName, reasonOfInterest: '' },
    { value: 'Ⱦ', pathOfInterest: parameterName, reasonOfInterest: '' },
    {
      value: '(｡◕ ∀ ◕｡)',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Emoji',
    },
    {
      value: '(ﾉಥ益ಥ）ﾉ﻿ ┻━┻',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Emoji',
    },
    { value: '😍', pathOfInterest: parameterName, reasonOfInterest: 'Smiley' },
    {
      value: '🐵 🙈 🙉 🙊',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Emoji',
    },
    {
      value: 'בְּרֵאשִׁית, בָּרָא אֱלֹהִים, אֵת הַשָּׁמַיִם, וְאֵת הָאָרֶץ',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Hebrew',
    },
    {
      value: 'הָיְתָהtestالصفحات التّحول',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Mixed',
    },
    {
      value: '﷽',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Small Arabic',
    },
    {
      value:
        'مُنَاقَشَةُ سُبُلِ اِسْتِخْدَامِ اللُّغَةِ فِي النُّظُمِ الْقَائِمَةِ وَفِيم يَخُصَّ التَّطْبِيقَاتُ الْحاسُوبِيَّةُ، ',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Arabic',
    },
    {
      value: '‪‪test‪',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Special Characters',
    },
    {
      value: '̦H̬̤̗̤͝e͜ ̜̥̝̻͍̟́w̕h̖̯͓o̝͙̖͎̱̮ ҉̺̙̞̟͈W̷̼̭a̺̪͍į͈͕̭͙̯̜t̶̼̮s̘͙͖̕ ̠̫̠B̻͍͙͉̳ͅe̵h̵̬͇̫͙i̹͓̳̳̮͎̫̕n͟d̴̪̜̖ ̰͉̩͇͙̲͞ͅT͖̼͓̪͢h͏͓̮̻e̬̝̟ͅ ̤̹̝W͙̞̝͔͇͝ͅa͏͓͔̹̼̣l̴͔̰̤̟͔ḽ̫.͕',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Complex Unicode',
    },
    {
      value:
        'Ｔｈｅ ｑｕｉｃｋ ｂｒｏｗｎ ｆｏｘ ｊｕｍｐｓ ｏｖｅｒ ｔｈｅ ｌａｚｙ ｄｏｇ',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Unicode Family',
    },
    {
      value: '𝐓𝐡𝐞 𝐪𝐮𝐢𝐜𝐤 𝐛𝐫𝐨𝐰𝐧 𝐟𝐨𝐱 𝐣𝐮𝐦𝐩𝐬 𝐨𝐯𝐞𝐫 𝐭𝐡𝐞 𝐥𝐚𝐳𝐲 𝐝𝐨𝐠',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Unicode Family',
    },
    {
      value: '𝕿𝖍𝖊 𝖖𝖚𝖎𝖈𝖐 𝖇𝖗𝖔𝖜𝖓 𝖋𝖔𝖝 𝖏𝖚𝖒𝖕𝖘 𝖔𝖛𝖊𝖗 𝖙𝖍𝖊 𝖑𝖆𝖟𝖞 𝖉𝖔𝖌',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Unicode Family',
    },
    {
      value:
        'Roses are \u001B[0;31mred\u001B[0m, violets are \u001B[0;34mblue. Hope you enjoy terminal hue',
      pathOfInterest: parameterName,
      reasonOfInterest: 'CLI Format Injection',
    },
    {
      value: 'But now...\u001B[20Cfor my greatest trick...\u001B[8m',
      pathOfInterest: parameterName,
      reasonOfInterest: 'CLI Format Injection',
    },
    {
      value:
        'The quic\b\b\b\b\b\bk brown fo\u0007\u0007\u0007\u0007\u0007\u0007\u0007\u0007\u0007\u0007\u0007x... [Beeeep]',
      pathOfInterest: parameterName,
      reasonOfInterest: 'Mixed Special',
    },
  ].map(
    (v: {
      value: string;
      pathOfInterest: string;
      reasonOfInterest: string;
    }): TrackingValue<string> => {
      return {
        ...v,
        series: Series.Valid,
      };
    },
  );
}
