/**
 * Katalogdaki ev yemekleri için sade tarifler (kendi yazımımız). Üç yerde kullanılır:
 * tarif önerisi, alışveriş listesi ve vitamin-mineral tahmini (scripts/build-micros.mjs).
 * `yieldGrams` pişmiş toplam ağırlıktır; katalogdaki porsiyonla tutar.
 * Kalori ve makrolar katalogdan gelir; tests/unit/recipes.test.ts malzemelerden hesaplananla karşılaştırır.
 */
export interface Recipe {
  /** Katalogdaki yemeğin kimliği */
  foodId: string;
  servings: number;
  minutes: number;
  yieldGrams: number;
  ingredients: [ingredientId: string, grams: number][];
  steps: { tr: string[]; en: string[] };
}

const r = (
  foodId: string,
  servings: number,
  minutes: number,
  yieldGrams: number,
  ingredients: [string, number][],
  tr: string[],
  en: string[],
): Recipe => ({ foodId, servings, minutes, yieldGrams, ingredients, steps: { tr, en } });

export const RECIPES: Recipe[] = [
  r(
    'mercimek-corbasi', 4, 35, 1000,
    [['kirmizi-mercimek', 120], ['sogan', 80], ['havuc', 70], ['patates', 80], ['un', 10], ['tereyagi', 15], ['salca', 15], ['tuz', 5]],
    ['Doğranmış soğanı tereyağında yumuşatın, unu ve salçayı ekleyip bir dakika çevirin.', 'Yıkanmış mercimeği, havucu, patatesi ve 1 litre suyu ekleyin.', 'Kısık ateşte 25 dakika, mercimek dağılana kadar pişirin.', 'Tuzunu ekleyip blenderdan geçirin.'],
    ['Soften the chopped onion in butter, then stir in the flour and tomato paste for a minute.', 'Add the rinsed lentils, carrot, potato and 1 litre of water.', 'Simmer for 25 minutes until the lentils fall apart.', 'Season with salt and blend until smooth.'],
  ),
  r(
    'ezogelin', 4, 40, 1000,
    [['kirmizi-mercimek', 90], ['bulgur', 25], ['pirinc', 25], ['sogan', 80], ['salca', 25], ['tereyagi', 15], ['nane', 3], ['tuz', 5]],
    ['Soğanı tereyağında kavurun, salçayı ekleyin.', 'Mercimek, bulgur, pirinç ve 1 litre suyu ekleyin.', '30 dakika kısık ateşte, ara sıra karıştırarak pişirin.', 'Nane ve tuzu ekleyip 5 dakika dinlendirin.'],
    ['Sauté the onion in butter and stir in the tomato paste.', 'Add the lentils, bulgur, rice and 1 litre of water.', 'Simmer for 30 minutes, stirring now and then.', 'Add mint and salt, then rest for 5 minutes.'],
  ),
  r(
    'yayla', 4, 30, 1000,
    [['yogurt', 400], ['pirinc', 50], ['un', 15], ['yumurta-sarisi', 17], ['tereyagi', 10], ['nane', 3], ['tuz', 5]],
    ['Pirinci 600 ml suda yumuşayana kadar haşlayın.', 'Yoğurt, un ve yumurta sarısını pürüzsüz çırpın.', 'Bir kepçe sıcak suyla ılıtıp tencereye yavaşça ekleyin; karıştırarak bir kez kaynatın.', 'Tereyağında nane kızdırıp üzerine gezdirin.'],
    ['Boil the rice in 600 ml of water until soft.', 'Whisk the yogurt, flour and egg yolk until smooth.', 'Warm the mixture with a ladle of hot water, pour it in slowly and bring to the boil once while stirring.', 'Heat the mint in butter and drizzle on top.'],
  ),
  r(
    'kuru-fasulye', 4, 75, 880,
    [['kuru-fasulye', 220], ['sogan', 100], ['salca', 30], ['biber', 40], ['aycicek-yagi', 20], ['tuz', 6]],
    ['Fasulyeyi bir gece suda bekletin, suyunu süzün.', 'Soğan ve biberi yağda yumuşatın, salçayı ekleyin.', 'Fasulyeyi ve üzerini geçecek kadar sıcak suyu ekleyin.', 'Yumuşayana kadar (düdüklüde 25, tencerede 60 dakika) pişirin, tuzu sonda ekleyin.'],
    ['Soak the beans overnight and drain.', 'Soften the onion and pepper in oil, then add the tomato paste.', 'Add the beans and enough hot water to cover.', 'Cook until tender (25 minutes in a pressure cooker, 60 in a pot) and salt at the end.'],
  ),
  r(
    'nohut', 4, 75, 880,
    [['nohut', 220], ['sogan', 100], ['salca', 30], ['aycicek-yagi', 20], ['tuz', 6]],
    ['Nohudu bir gece suda bekletin, suyunu süzün.', 'Soğanı yağda kavurup salçayı ekleyin.', 'Nohudu ve üzerini iki parmak geçecek sıcak suyu ekleyin.', 'Yumuşayana kadar pişirin, tuzunu sonda ekleyin.'],
    ['Soak the chickpeas overnight and drain.', 'Sauté the onion in oil and add the tomato paste.', 'Add the chickpeas and hot water to cover by two fingers.', 'Cook until tender and salt at the end.'],
  ),
  r(
    'taze-fasulye', 4, 50, 800,
    [['taze-fasulye', 600], ['domates', 150], ['sogan', 80], ['zeytinyagi', 45], ['seker', 4], ['tuz', 5]],
    ['Fasulyeleri ayıklayıp ikiye bölün.', 'Soğanı zeytinyağında yumuşatın, fasulye ve rendelenmiş domatesi ekleyin.', 'Şeker, tuz ve yarım su bardağı suyla kısık ateşte 40 dakika pişirin.', 'Tencerede ılıtıp servis edin.'],
    ['Trim the beans and halve them.', 'Soften the onion in olive oil, then add the beans and grated tomato.', 'Cook gently for 40 minutes with the sugar, salt and half a glass of water.', 'Let it cool in the pot and serve lukewarm.'],
  ),
  r(
    'imam-bayildi', 4, 60, 800,
    [['patlican', 700], ['sogan', 200], ['domates', 200], ['biber', 50], ['sarimsak', 10], ['maydanoz', 10], ['zeytinyagi', 70], ['tuz', 5]],
    ['Patlıcanları alacalı soyup tuzlu suda 20 dakika bekletin, kurulayın.', 'Yağın yarısıyla fırında 200 °C’de 20 dakika yumuşatın.', 'Kalan yağda soğan, biber ve sarımsağı çevirin; domates ve maydanozu ekleyin.', 'Patlıcanları yarıp iç harcı doldurun, 25 dakika daha pişirin.'],
    ['Peel the eggplants in stripes, soak in salted water for 20 minutes and pat dry.', 'Roast with half of the oil at 200 °C for 20 minutes.', 'Cook the onion, pepper and garlic in the rest of the oil; add the tomato and parsley.', 'Slit the eggplants, fill them and bake for another 25 minutes.'],
  ),
  r(
    'karniyarik', 4, 60, 1000,
    [['patlican', 700], ['kiyma', 250], ['sogan', 100], ['domates', 150], ['biber', 60], ['salca', 20], ['aycicek-yagi', 50], ['tuz', 5]],
    ['Patlıcanları alacalı soyup yağla fırında 200 °C’de 20 dakika yumuşatın.', 'Kıymayı soğanla kavurun; biber, domates ve tuzu ekleyin.', 'Patlıcanları yarıp harcı doldurun, üzerine sulandırılmış salça dökün.', '25 dakika daha pişirin.'],
    ['Peel the eggplants in stripes, oil them and roast at 200 °C for 20 minutes.', 'Brown the ground beef with the onion; add the pepper, tomato and salt.', 'Slit and fill the eggplants, then pour over the diluted tomato paste.', 'Bake for another 25 minutes.'],
  ),
  r(
    'menemen', 2, 15, 400,
    [['yumurta', 200], ['domates', 200], ['biber', 80], ['zeytinyagi', 14], ['tuz', 3]],
    ['Biberleri zeytinyağında yumuşatın.', 'Doğranmış domatesi ekleyip suyunu çekene kadar pişirin.', 'Yumurtaları kırın, tuzu ekleyin.', 'Hafifçe karıştırıp istediğiniz kıvamda ocaktan alın.'],
    ['Soften the peppers in olive oil.', 'Add the chopped tomato and cook until most of the juice is gone.', 'Crack in the eggs and add the salt.', 'Stir gently and take off the heat when set to your liking.'],
  ),
  r(
    'bulgur-pilavi', 4, 25, 600,
    [['bulgur', 200], ['sogan', 60], ['domates', 100], ['salca', 10], ['tereyagi', 15], ['tuz', 4]],
    ['Soğanı tereyağında kavurun, salça ve domatesi ekleyin.', 'Bulguru ekleyip bir dakika çevirin.', '400 ml sıcak su ve tuzu ekleyin, kısık ateşte suyunu çekene kadar pişirin.', '10 dakika demlendirin.'],
    ['Sauté the onion in butter, then add the tomato paste and tomato.', 'Stir in the bulgur for a minute.', 'Add 400 ml of hot water and the salt; cook gently until absorbed.', 'Rest for 10 minutes.'],
  ),
  r(
    'pirinc-pilavi', 4, 30, 600,
    [['pirinc', 200], ['sehriye', 20], ['tereyagi', 25], ['tuz', 4]],
    ['Pirinci ılık tuzlu suda 20 dakika bekletip yıkayın.', 'Şehriyeyi tereyağında pembeleştirin, süzülmüş pirinci ekleyip çevirin.', '350 ml sıcak su ve tuzu ekleyin, kısık ateşte suyunu çektirin.', '10 dakika demlendirin.'],
    ['Soak the rice in warm salted water for 20 minutes and rinse.', 'Brown the vermicelli in butter, add the drained rice and stir.', 'Add 350 ml of hot water and the salt; cook gently until absorbed.', 'Rest for 10 minutes.'],
  ),
  r(
    'kisir', 4, 25, 600,
    [['bulgur', 180], ['salca', 30], ['zeytinyagi', 28], ['limon-suyu', 30], ['domates', 80], ['taze-sogan', 50], ['maydanoz', 40], ['tuz', 4]],
    ['İnce bulgurun üzerine 200 ml sıcak su döküp 15 dakika kapalı bekletin.', 'Salçayı ve zeytinyağını yedirin.', 'İnce kıyılmış domates, taze soğan ve maydanozu ekleyin.', 'Limon ve tuzla karıştırıp dinlendirin.'],
    ['Pour 200 ml of hot water over fine bulgur and rest covered for 15 minutes.', 'Work in the tomato paste and olive oil.', 'Add the finely chopped tomato, spring onion and parsley.', 'Mix with lemon and salt, then let it rest.'],
  ),
  r(
    'mercimek-koftesi', 5, 40, 900,
    [['kirmizi-mercimek', 180], ['bulgur', 130], ['sogan', 100], ['zeytinyagi', 25], ['salca', 20], ['taze-sogan', 40], ['maydanoz', 30], ['tuz', 5]],
    ['Mercimeği 500 ml suda yumuşayana kadar haşlayın.', 'Ocaktan alıp ince bulguru ekleyin, 20 dakika kapalı bekletin.', 'Soğanı zeytinyağında kavurup salçayı ekleyin, harca katın.', 'Yeşillik ve tuzla yoğurup yaklaşık 30 köfte şekillendirin.'],
    ['Boil the lentils in 500 ml of water until soft.', 'Take off the heat, stir in fine bulgur and cover for 20 minutes.', 'Sauté the onion in olive oil with the tomato paste and add to the mixture.', 'Knead with the herbs and salt, then shape about 30 pieces.'],
  ),
  r(
    'coban-salatasi', 4, 10, 800,
    [['domates', 400], ['salatalik', 250], ['biber', 60], ['sogan', 50], ['maydanoz', 10], ['zeytinyagi', 28], ['limon-suyu', 15], ['tuz', 3]],
    ['Bütün sebzeleri küçük küpler halinde doğrayın.', 'Maydanozu kıyıp ekleyin.', 'Zeytinyağı, limon ve tuzla karıştırıp bekletmeden servis edin.'],
    ['Dice all the vegetables finely.', 'Chop and add the parsley.', 'Dress with olive oil, lemon and salt and serve right away.'],
  ),
  r(
    'cacik', 4, 10, 800,
    [['yogurt', 450], ['salatalik', 200], ['sarimsak', 5], ['nane', 2], ['zeytinyagi', 5], ['tuz', 3]],
    ['Salatalığı rendeleyin veya küçük doğrayın.', 'Yoğurdu 150 ml soğuk suyla çırpın.', 'Ezilmiş sarımsak, salatalık, nane ve tuzu ekleyin.', 'Üzerine zeytinyağı gezdirip soğuk servis edin.'],
    ['Grate or finely chop the cucumber.', 'Whisk the yogurt with 150 ml of cold water.', 'Add crushed garlic, cucumber, mint and salt.', 'Drizzle with olive oil and serve cold.'],
  ),
  r(
    'tavuk-sote', 4, 30, 800,
    [['tavuk-gogsu', 550], ['sogan', 100], ['biber', 150], ['domates', 150], ['aycicek-yagi', 40], ['tuz', 5]],
    ['Kuşbaşı tavuğu kızgın yağda renk alana kadar soteleyin.', 'Soğan ve biberi ekleyip 5 dakika çevirin.', 'Domates ve tuzu ekleyin.', 'Tavuk içine kadar pişene dek 12-15 dakika kapalı pişirin.'],
    ['Brown the diced chicken in hot oil.', 'Add the onion and pepper and stir for 5 minutes.', 'Add the tomato and salt.', 'Cover and cook for 12-15 minutes until the chicken is cooked through.'],
  ),
  r(
    'tavuk-izgara', 4, 20, 600,
    [['tavuk-gogsu', 800], ['limon-suyu', 15], ['tuz', 4]],
    ['Tavuk göğüslerini eşit kalınlıkta açın.', 'Limon ve tuzla 15 dakika bekletin.', 'Kızgın ızgarada her yüzünü 5-6 dakika, içi pembe kalmayana kadar pişirin.'],
    ['Pound the chicken breasts to an even thickness.', 'Rest with lemon and salt for 15 minutes.', 'Grill for 5-6 minutes per side until no pink remains.'],
  ),
  r(
    'izgara-kofte', 4, 30, 720,
    [['kiyma', 600], ['sogan', 80], ['galeta', 40], ['yumurta', 50], ['maydanoz', 10], ['tuz', 6]],
    ['Rendelenmiş soğan ve diğer malzemelerle kıymayı iyice yoğurun.', '30 dakika buzdolabında dinlendirin.', 'Yaklaşık 24 köfte şekillendirin.', 'Kızgın ızgara ya da tavada her yüzünü 4 dakika pişirin.'],
    ['Knead the ground beef well with grated onion and the other ingredients.', 'Chill for 30 minutes.', 'Shape about 24 meatballs.', 'Grill or pan-fry for 4 minutes per side.'],
  ),
  r(
    'dolma-biber', 4, 60, 1040,
    [['dolmalik-biber', 500], ['kiyma', 250], ['pirinc', 80], ['sogan', 100], ['domates', 120], ['salca', 20], ['zeytinyagi', 15], ['nane', 3], ['tuz', 6]],
    ['Kıyma, yıkanmış pirinç, soğan, nane, tuz ve domatesin yarısını karıştırın.', '8 biberin içini çıkarıp gevşekçe doldurun.', 'Tencereye dizin; salçalı su ve zeytinyağını ekleyin.', 'Kısık ateşte 45 dakika pişirin.'],
    ['Mix the ground beef, rinsed rice, onion, mint, salt and half of the tomato.', 'Core 8 peppers and fill them loosely.', 'Stand them in a pot; add diluted tomato paste and the olive oil.', 'Simmer for 45 minutes.'],
  ),
  r(
    'sarma', 6, 90, 800,
    [['asma-yapragi', 120], ['pirinc', 160], ['sogan', 200], ['zeytinyagi', 50], ['kus-uzumu', 15], ['cam-fistigi', 15], ['limon-suyu', 20], ['nane', 4], ['tuz', 2]],
    ['Yaprakları sıcak suda bekletip tuzunu alın.', 'Soğanı zeytinyağında kavurun; pirinç, fıstık, kuş üzümü ve naneyi ekleyip çevirin.', 'Yaklaşık 40 yaprağı sıkmadan sarın, tencereye dizin.', 'Limonlu su ekleyip kısık ateşte 45 dakika pişirin.'],
    ['Soak the leaves in hot water to remove the salt.', 'Sauté the onion in olive oil; stir in the rice, pine nuts, currants and mint.', 'Roll about 40 leaves loosely and pack them in a pot.', 'Add water with lemon and simmer for 45 minutes.'],
  ),
  r(
    'levrek', 2, 25, 400,
    [['levrek', 500], ['zeytinyagi', 10], ['limon-suyu', 15], ['tuz', 3]],
    ['Balığı yıkayıp kurulayın, iki yüzüne zeytinyağı ve tuz sürün.', 'Kızgın ızgarada her yüzünü 6-8 dakika pişirin.', 'Limonla servis edin.'],
    ['Rinse and dry the fish; rub both sides with olive oil and salt.', 'Grill for 6-8 minutes per side.', 'Serve with lemon.'],
  ),
  r(
    'humus', 8, 20, 830,
    [['nohut', 200], ['tahin', 150], ['limon-suyu', 40], ['sarimsak', 8], ['zeytinyagi', 30], ['tuz', 5]],
    ['Bir gece bekletilmiş nohudu çok yumuşak olana kadar haşlayın.', 'Tahin, limon, sarımsak ve tuzla blenderdan geçirin.', 'Haşlama suyuyla kıvamını açın.', 'Zeytinyağı gezdirip servis edin.'],
    ['Boil the soaked chickpeas until very soft.', 'Blend with tahini, lemon, garlic and salt.', 'Loosen with some of the cooking water.', 'Drizzle with olive oil and serve.'],
  ),
  r(
    'sutlac', 4, 40, 720,
    [['sut', 600], ['pirinc', 50], ['seker', 90], ['nisasta', 10]],
    ['Pirinci az suda yumuşayana kadar haşlayın.', 'Süt ve şekeri ekleyip 15 dakika kısık ateşte pişirin.', 'Az sütle açılmış nişastayı ekleyip koyulaşana kadar karıştırın.', 'Kaselere paylaştırıp soğutun.'],
    ['Boil the rice in a little water until soft.', 'Add the milk and sugar and simmer for 15 minutes.', 'Stir in the cornstarch mixed with a little milk until thickened.', 'Divide into bowls and chill.'],
  ),
];

export const RECIPE_BY_FOOD = new Map(RECIPES.map((x) => [x.foodId, x]));
