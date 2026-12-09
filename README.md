# Symulator maszyny Turinga

Edytowalna taśma i tablica sterująca, tekstowy graf ASCII oraz historia obliczeń z zaznaczoną głowicą. Domyślna tablica jest pusta. Własną maszynę można wczytać z pliku .mt lub wpisać jej reguły ręcznie.

Przycisk „Zapisz .mt” wypisuje tablicę sterującą zgodną z formatem referencyjnym. Ten format nie przechowuje treści taśmy, pozycji głowicy ani osobnej listy stanów końcowych. Starsze zapisane konfiguracje JSON nadal można wczytać, ale eksport jest wyłącznie w .mt. Wczytane pliki nie opuszczają przeglądarki.

## Uruchomienie

Z Node.js 24:

    npm ci
    npm run dev
    npm test
    npm run build

Build produkcyjny trafia do dist/. Ścieżki do zasobów są względne, żeby działały też pod /turing-web/ na GitHub Pages.

## GitHub Pages

W Settings → Pages → Build and deployment → Source wybierz GitHub Actions. Workflow sprawdza typy, wykonuje testy i buduje stronę. Na main publikuje dist/; można też uruchomić go ręcznie.
