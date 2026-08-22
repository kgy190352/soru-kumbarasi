export const ERROR_TAGS = [
  { id: 'islem-hatasi', label: 'İşlem Hatası', icon: 'calculator-variant-outline' },
  { id: 'formul-unuttum', label: 'Formül Unuttum', icon: 'function-variant' },
  { id: 'kavram-eksigi', label: 'Kavram Eksiği', icon: 'book-open-variant' },
  { id: 'yanlis-okudum', label: 'Soruyu Yanlış Okudum', icon: 'eye-off-outline' },
  { id: 'sure-yetmedi', label: 'Süre Yetmedi', icon: 'timer-off-outline' },
  { id: 'dikkatsizlik', label: 'Dikkatsizlik', icon: 'alert-circle-outline' },
  { id: 'hic-bilmiyordum', label: 'Hiç Bilmiyordum', icon: 'help-circle-outline' },
];

export function tagLabel(id) {
  const t = ERROR_TAGS.find((x) => x.id === id);
  return t ? t.label : id;
}