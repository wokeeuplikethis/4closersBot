ПАПКА ДЛЯ ИЗОБРАЖЕНИЙ  (4closers/images/)

Просто положите файлы с этими именами — приложение найдёт их само, ничего в коде менять не нужно.
Пока файла нет, на его месте показывается заглушка.

1) ЛОГОТИП (в шапке, слева)
   images/logo.png            (можно .svg, .webp, .jpg)
   Лучше PNG/SVG с прозрачным фоном, высота в шапке 34px.

2) ГЕРБЫ ГОРОДОВ (рядом с заголовком «БЛИЗКИЕ» и внутри переключателя МСК/СПБ)
   images/cities/msk.png      (можно .svg, .webp, .jpg)
   images/cities/spb.png
   ВАЖНО: нужен PNG/SVG с ПРОЗРАЧНЫМ фоном. В переключателе герб перекрашивается
   в цвет текста (чёрный на белом ползунке, белый на чёрном) по прозрачности картинки.

3) ФОТО КАРТОЧЕК (верхняя часть карточки услуги или мерча)
   images/cards/<id>.jpg      (можно .jpeg, .png, .webp)
   Рекомендуемый размер ~ 800x600, горизонтальные фото. Картинка обрезается по центру.
   Имена файлов:

   МОСКВА
     images/cards/msk-light.jpg   — Аренда LIGHT ROOM
     images/cards/msk-pro.jpg   — Аренда PRO ROOM
     images/cards/msk-rec.jpg   — Запись со звукорежиссером
     images/cards/msk-mix.jpg   — Сведение
     images/cards/msk-beat.jpg   — Бит на заказ
     images/cards/msk-master.jpg   — Мастеринг
     images/cards/msk-dist.jpg   — Дистрибуция
     images/cards/msk-hoodie.jpg   — Худи
     images/cards/msk-tee.jpg   — Футболка
     images/cards/msk-cap.jpg   — Кепка
     images/cards/msk-bag.jpg   — Шоппер

   САНКТ-ПЕТЕРБУРГ
     images/cards/spb-rent.jpg   — Аренда
     images/cards/spb-rec.jpg   — Запись со звукорежиссером
     images/cards/spb-mix.jpg   — Сведение
     images/cards/spb-beat.jpg   — Бит на заказ
     images/cards/spb-master.jpg   — Мастеринг
     images/cards/spb-dist.jpg   — Дистрибуция
     images/cards/spb-hoodie.jpg   — Худи
     images/cards/spb-tee.jpg   — Футболка
     images/cards/spb-long.jpg   — Лонгслив
     images/cards/spb-cap.jpg   — Кепка

Эти id заданы в app.js, в объекте SERVICES. Если добавите новую услугу — имя файла = её id.
