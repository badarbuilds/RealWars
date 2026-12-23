package com.badarbuilds.realwars;

import android.hardware.*;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.app.Activity;
import android.content.Context;

// Read the most recent attitude once per animation frame, without queuing
// sensor callbacks onto the WebView's renderer.
public final class Gyro implements SensorEventListener {
    private final Activity activity;
    private final SensorManager manager;
    private final Sensor sensor;
    private final float[] q = new float[4];
    private boolean active, requested;
    private volatile String sample = "";
    Gyro(Activity activity, WebView web) {
        this.activity = activity;
        manager = (SensorManager)activity.getSystemService(Context.SENSOR_SERVICE);
        Sensor game = manager.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR);
        sensor = game != null ? game : manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        if(sensor != null) web.addJavascriptInterface(this,"Attitude");
    }
    @JavascriptInterface public String read(){ return sample; }
    @JavascriptInterface public void enable(boolean value){
        activity.runOnUiThread(new Runnable(){ public void run(){ requested=value; update(); }});
    }
    void foreground(boolean visible){active=visible;update();}
    private void update(){
        manager.unregisterListener(this);
        sample="";
        if(sensor!=null && active && requested)
            manager.registerListener(this,sensor,SensorManager.SENSOR_DELAY_GAME);
    }
    @Override public void onSensorChanged(SensorEvent e){
        SensorManager.getQuaternionFromVector(q,e.values);
        sample=q[1]+","+q[2]+","+q[3]+","+q[0]+","+activity.getWindowManager().getDefaultDisplay().getRotation();
    }
    @Override public void onAccuracyChanged(Sensor s,int a){}
}
