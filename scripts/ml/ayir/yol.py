# Yollar: AYIR_KLASOR eğitim verisinin ve ara dosyaların klasörüdür (depo dışında). Alt klasörler README.md içinde.
import os
KOK = os.environ['AYIR_KLASOR'].replace('\\', '/').rstrip('/') + '/'
DEPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')).replace('\\', '/') + '/'
