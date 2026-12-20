package org.retrophone.research;
import android.content.Context;
import java.io.File;
// Android rasterization/JNI is not executed by these host ReaderCore tests.
final class PhoneOcr implements AutoCloseable {
    PhoneOcr(Context c,File f,String l){throw new AssertionError("Unexpected Android OCR call");}
    String readPage(int i){throw new AssertionError("Unexpected Android OCR call");}
    public void close(){}
}
