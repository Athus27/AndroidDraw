package com.edsonmatematico.benehimedraw;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SceneDocumentsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
