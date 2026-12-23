"use client";
import {forwardRef,useState,type InputHTMLAttributes} from "react";
import {useLanguage,type UiLanguage} from "./language";

const pick={
  zh:"选择文件","zh-TW":"選擇檔案",en:"Choose file",de:"Datei auswählen",fr:"Choisir un fichier",
  es:"Elegir archivo",pt:"Escolher ficheiro",it:"Scegli file",pl:"Wybierz plik",nl:"Bestand kiezen",
  ar:"اختيار ملف",ru:"Выбрать файл",ja:"ファイルを選択",ko:"파일 선택",
} satisfies Record<UiLanguage,string>;

// A browser's native chooser caption follows the device language. Keep the
// real input for tab navigation, labels and drag/drop, and render our caption.
export const LocalFilePicker=forwardRef<HTMLInputElement,InputHTMLAttributes<HTMLInputElement>>(
  function LocalFilePicker({onChange,...props},ref){
    const lang=useLanguage();
    const [selection,setSelection]=useState("");
    return <span className="local-file-picker">
      <bdi>{selection||pick[lang]}</bdi>
      <input {...props} type="file" ref={ref} title={selection||pick[lang]}
        onChange={event=>{
          const input=event.currentTarget;
          const label=Array.from(input.files??[],f=>f.name).join(", ");
          onChange?.(event);
          setSelection(input.value?label:"");
        }}/>
    </span>;
  }
);
